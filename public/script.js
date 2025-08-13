/*
 * Frontend logic for the wrestling predictions app.
 *
 * This script handles user authentication, fetching and displaying
 * events, submitting predictions, viewing scoreboards, and
 * administrative actions such as creating events, adding matches
 * and entering results. It relies on a simple REST API exposed by
 * server.js and uses the browser's localStorage to persist the
 * user's authentication token between page reloads.
 */

(function() {
  const apiBase = '/api';

  // Elements
  const authSection = document.getElementById('auth-section');
  const eventsSection = document.getElementById('events-section');
  const adminSection = document.getElementById('admin-section');
  const navAuth = document.getElementById('nav-auth');
  const eventsList = document.getElementById('events-list');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const loginMsg = document.getElementById('login-msg');
  const registerMsg = document.getElementById('register-msg');
  const logoutBtn = document.getElementById('logout-btn');
  const createEventForm = document.getElementById('create-event-form');
  const adminEventsContainer = document.getElementById('admin-events');
  const eventModal = new bootstrap.Modal(document.getElementById('eventModal'));
  const eventModalLabel = document.getElementById('eventModalLabel');
  const eventModalBody = document.getElementById('event-modal-body');

  // Current user and token (loaded from localStorage)
  let currentUser = null;
  let authToken = null;

  // Helper: save token and user to localStorage
  function saveAuth(token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    authToken = token;
    currentUser = user;
  }

  // Helper: clear auth
  function clearAuth() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    authToken = null;
    currentUser = null;
  }

  // Helper: load auth from storage
  function loadAuth() {
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr);
        authToken = token;
        currentUser = user;
      } catch (e) {
        clearAuth();
      }
    }
  }

  // Helper: build headers with auth
  function buildHeaders(extra = {}) {
    const headers = { 'Content-Type': 'application/json', ...extra };
    if (authToken) {
      headers['Authorization'] = 'Bearer ' + authToken;
    }
    return headers;
  }

  // General API request function
  async function apiRequest(endpoint, options = {}) {
    const url = apiBase + endpoint;
    const response = await fetch(url, {
      method: options.method || 'GET',
      headers: buildHeaders(options.headers),
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const error = data && data.error ? data.error : 'Server error';
      throw new Error(error);
    }
    return data;
  }

  // Update navigation links based on auth state
  function updateNav() {
    navAuth.innerHTML = '';
    if (!currentUser) {
      navAuth.innerHTML = '<li class="nav-item"><span class="nav-link">Guest</span></li>';
    } else {
      navAuth.innerHTML = `<li class="nav-item"><span class="nav-link">Logged in as <strong>${currentUser.username}</strong>${currentUser.role === 'admin' ? ' (Admin)' : ''}</span></li>`;
    }
  }

  // Render events list
  async function loadEvents() {
    try {
      const events = await apiRequest('/events');
      eventsList.innerHTML = '';
      if (events.length === 0) {
        eventsList.innerHTML = '<p>No events available.</p>';
      } else {
        events.forEach(event => {
          const card = document.createElement('div');
          card.className = 'col-md-4 mb-3';
          card.innerHTML = `
            <div class="card h-100">
              <div class="card-body d-flex flex-column">
                <h5 class="card-title">${event.name}</h5>
                <h6 class="card-subtitle mb-2 text-muted">${event.date}</h6>
                <p class="card-text">Matches: ${event.matches.length}</p>
                <div class="mt-auto">
                  <button class="btn btn-primary me-2" data-event-id="${event.id}">Predict/View</button>
                  <button class="btn btn-outline-secondary" data-scoreboard-id="${event.id}">Scoreboard</button>
                </div>
              </div>
            </div>
          `;
          eventsList.appendChild(card);
          // Attach listeners after insertion
          const btnPredict = card.querySelector('button[data-event-id]');
          const btnScore = card.querySelector('button[data-scoreboard-id]');
          btnPredict.addEventListener('click', () => openEvent(event));
          btnScore.addEventListener('click', () => openScoreboard(event));
        });
      }
    } catch (err) {
      console.error(err);
      eventsList.innerHTML = `<div class="text-danger">Failed to load events: ${err.message}</div>`;
    }
  }

  // Show login/register or events sections based on auth
  function updateVisibility() {
    if (!currentUser) {
      authSection.classList.remove('hidden');
      eventsSection.classList.add('hidden');
    } else {
      authSection.classList.add('hidden');
      eventsSection.classList.remove('hidden');
      if (currentUser.role === 'admin') {
        adminSection.classList.remove('hidden');
        loadAdminControls();
      } else {
        adminSection.classList.add('hidden');
      }
      loadEvents();
    }
    updateNav();
  }

  // Handle login submission
  loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    loginMsg.textContent = '';
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    try {
      const data = await apiRequest('/login', {
        method: 'POST',
        body: { username, password },
      });
      saveAuth(data.token, data.user);
      loginForm.reset();
      updateVisibility();
    } catch (err) {
      loginMsg.textContent = err.message;
    }
  });

  // Handle registration submission
  registerForm.addEventListener('submit', async e => {
    e.preventDefault();
    registerMsg.textContent = '';
    const username = document.getElementById('register-username').value.trim();
    const password = document.getElementById('register-password').value;
    try {
      const data = await apiRequest('/register', {
        method: 'POST',
        body: { username, password },
      });
      registerMsg.classList.remove('text-danger');
      registerMsg.classList.add('text-success');
      registerMsg.textContent = 'Registration successful! You can now log in.';
      registerForm.reset();
    } catch (err) {
      registerMsg.classList.remove('text-success');
      registerMsg.classList.add('text-danger');
      registerMsg.textContent = err.message;
    }
  });

  // Handle logout
  logoutBtn.addEventListener('click', () => {
    clearAuth();
    updateVisibility();
  });

  // Open event details modal for predictions or viewing matches
  function openEvent(event) {
    eventModalLabel.textContent = event.name + ' (' + event.date + ')';
    eventModalBody.innerHTML = '';
    // Build matches list
    const matchesContainer = document.createElement('div');
    matchesContainer.className = 'mb-3';
    matchesContainer.innerHTML = '<h5>Matches</h5>';
    // For predictions form
    const form = document.createElement('form');
    form.id = 'predictions-form';
    event.matches.forEach(match => {
      const div = document.createElement('div');
      div.className = 'mb-3';
      const label = document.createElement('label');
      label.className = 'form-label';
      label.textContent = match.title;
      const select = document.createElement('select');
      select.className = 'form-select';
      select.dataset.matchId = match.id;
      match.participants.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p;
        opt.textContent = p;
        select.appendChild(opt);
      });
      // Pre-select existing prediction if available
      if (currentUser) {
        const pred = dbGetPredictionForUser(event.id, match.id);
        if (pred) {
          select.value = pred.prediction;
        }
      }
      div.appendChild(label);
      div.appendChild(select);
      // If match result is set, show it
      if (match.result) {
        const resultBadge = document.createElement('span');
        resultBadge.className = 'badge bg-info ms-2';
        resultBadge.textContent = 'Winner: ' + match.result;
        label.appendChild(resultBadge);
      }
      // If admin and result not set, add result input
      if (currentUser && currentUser.role === 'admin' && !match.result) {
        const resultSelect = document.createElement('select');
        resultSelect.className = 'form-select mt-2';
        resultSelect.dataset.resultMatchId = match.id;
        const placeholder = document.createElement('option');
        placeholder.text = 'Set result';
        placeholder.disabled = true;
        placeholder.selected = true;
        resultSelect.appendChild(placeholder);
        match.participants.forEach(p => {
          const opt2 = document.createElement('option');
          opt2.value = p;
          opt2.textContent = p;
          resultSelect.appendChild(opt2);
        });
        const btnSet = document.createElement('button');
        btnSet.type = 'button';
        btnSet.className = 'btn btn-sm btn-outline-primary mt-2';
        btnSet.textContent = 'Record Result';
        btnSet.addEventListener('click', async () => {
          const resultVal = resultSelect.value;
          if (!resultVal) return;
          try {
            await apiRequest(`/events/${event.id}/results/${match.id}`, {
              method: 'POST',
              body: { result: resultVal },
            });
            // Refresh event data and re-open modal
            await refreshEvent(event.id);
          } catch (err) {
            alert('Error: ' + err.message);
          }
        });
        div.appendChild(resultSelect);
        div.appendChild(btnSet);
      }
      matchesContainer.appendChild(div);
    });
    form.appendChild(matchesContainer);
    // Submit predictions button
    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'btn btn-success';
    submitBtn.textContent = 'Submit Predictions';
    form.appendChild(submitBtn);
    // Scoreboard button
    const scoreboardBtn = document.createElement('button');
    scoreboardBtn.type = 'button';
    scoreboardBtn.className = 'btn btn-secondary ms-2';
    scoreboardBtn.textContent = 'View Scoreboard';
    scoreboardBtn.addEventListener('click', () => openScoreboard(event));
    form.appendChild(scoreboardBtn);
    // Handle predictions submission
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const selects = form.querySelectorAll('select[data-match-id]');
      const preds = [];
      selects.forEach(sel => {
        preds.push({ matchId: parseInt(sel.dataset.matchId, 10), prediction: sel.value });
      });
      try {
        await apiRequest(`/events/${event.id}/predictions`, {
          method: 'POST',
          body: { predictions: preds },
        });
        alert('Predictions saved!');
        // Refresh event data for scoreboard etc.
        await refreshEvent(event.id);
      } catch (err) {
        alert('Error: ' + err.message);
      }
    });
    eventModalBody.appendChild(form);
    eventModal.show();
  }

  // Fetch updated event details and re-open modal
  async function refreshEvent(eventId) {
    try {
      // Reload events and open the refreshed event
      const events = await apiRequest('/events');
      const refreshed = events.find(e => e.id === eventId);
      if (refreshed) {
        // update local event reference in UI
        openEvent(refreshed);
        loadEvents();
        if (currentUser && currentUser.role === 'admin') {
          loadAdminControls();
        }
      }
    } catch (err) {
      console.error(err);
    }
  }

  // Show scoreboard modal
  async function openScoreboard(event) {
    try {
      const data = await apiRequest(`/events/${event.id}/scoreboard`);
      eventModalLabel.textContent = `Scoreboard for ${data.event.name}`;
      const list = document.createElement('ol');
      data.scores.forEach(score => {
        const li = document.createElement('li');
        li.textContent = `${score.username}: ${score.points} point${score.points === 1 ? '' : 's'}`;
        list.appendChild(li);
      });
      eventModalBody.innerHTML = '';
      eventModalBody.appendChild(list);
      eventModal.show();
    } catch (err) {
      alert('Error fetching scoreboard: ' + err.message);
    }
  }

  // Helpers for local predictions (search through db.predictions? but we cannot access DB here; we'll fetch predictions once maybe; to preselect predictions we need to know previously saved predictions. We'll fetch scoreboard? But scoreboard does not contain predictions. For simplicity, skip preselecting predictions.)
  function dbGetPredictionForUser(eventId, matchId) {
    // Not implemented: In this simplified frontend, we do not cache predictions.
    // Could fetch from localStorage or separate endpoint.
    return null;
  }

  // Admin controls: list events with forms to add matches
  async function loadAdminControls() {
    adminEventsContainer.innerHTML = '';
    try {
      const events = await apiRequest('/events');
      if (events.length === 0) {
        adminEventsContainer.innerHTML = '<p>No events created yet.</p>';
      }
      events.forEach(event => {
        const wrapper = document.createElement('div');
        wrapper.className = 'mb-4 border rounded p-3';
        wrapper.innerHTML = `<h5>${event.name} <small class="text-muted">${event.date}</small></h5>`;
        // Matches list
        const list = document.createElement('ul');
        list.className = 'list-group list-group-flush mb-2';
        event.matches.forEach(match => {
          const li = document.createElement('li');
          li.className = 'list-group-item';
          li.textContent = `${match.title} (${match.participants.join(' vs ')})` + (match.result ? ` - Winner: ${match.result}` : '');
          list.appendChild(li);
        });
        wrapper.appendChild(list);
        // Form to add match
        const matchForm = document.createElement('form');
        matchForm.className = 'row g-2';
        matchForm.innerHTML = `
          <div class="col-md-4">
            <input type="text" class="form-control" placeholder="Match title" required />
          </div>
          <div class="col-md-6">
            <input type="text" class="form-control" placeholder="Participants (comma separated)" required />
          </div>
          <div class="col-md-2">
            <button type="submit" class="btn btn-outline-primary w-100">Add Match</button>
          </div>
        `;
        matchForm.addEventListener('submit', async ev => {
          ev.preventDefault();
          const title = matchForm.querySelector('input:nth-child(1)').value.trim();
          const participants = matchForm.querySelector('input:nth-child(2)').value.split(',').map(p => p.trim()).filter(Boolean);
          if (title && participants.length >= 2) {
            try {
              await apiRequest(`/events/${event.id}/matches`, {
                method: 'POST',
                body: { title, participants },
              });
              loadAdminControls();
            } catch (err) {
              alert('Error adding match: ' + err.message);
            }
          }
        });
        wrapper.appendChild(matchForm);
        adminEventsContainer.appendChild(wrapper);
      });
    } catch (err) {
      adminEventsContainer.innerHTML = `<div class="text-danger">Error loading admin controls: ${err.message}</div>`;
    }
  }

  // Handle event creation by admin
  createEventForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    const name = document.getElementById('event-name').value.trim();
    const date = document.getElementById('event-date').value;
    if (!name || !date) return;
    try {
      await apiRequest('/events', {
        method: 'POST',
        body: { name, date },
      });
      // Clear fields
      createEventForm.reset();
      // Reload events
      loadEvents();
      loadAdminControls();
    } catch (err) {
      alert('Error creating event: ' + err.message);
    }
  });

  // Initialize
  loadAuth();
  updateVisibility();
})();