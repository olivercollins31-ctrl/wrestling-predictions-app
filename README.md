# Pro Wrestling Predictions App

This project is a simple full‑stack web application that allows users to predict the winners of upcoming pro wrestling pay‑per‑view (PPV) matches and compete on a public leaderboard. It is intended purely for entertainment; there are no entry fees or prizes involved.

## Features

* **User registration & login** – Anyone can create a free account and log in securely. Passwords are salted and hashed using SHA‑256 before being stored.
* **Admin user** – An admin account (`admin`/`admin`) is pre‑configured. Admins can create events, add matches and record results.
* **Event management** – Admins can create new PPV events with a name and date, and add multiple matches with any number of participants.
* **Predictions** – Logged‑in users can submit their predicted winners for each match in an event. Users can update their predictions any time before results are recorded.
* **Results & scoring** – When an admin records a match result, the system automatically awards one point to every user who correctly predicted the winner. A leaderboard shows each user’s points per event.
* **No external dependencies** – The backend uses only built‑in Node.js modules and stores data in a JSON file. The frontend uses vanilla JavaScript and Bootstrap via CDN.

## Project structure

```
wrestling-predictions-app/
  server.js       # HTTP server and REST API implemented with Node.js
  data.json       # Persistent datastore for users, events, matches and predictions
  public/
    index.html    # Single‑page web app
    script.js     # Frontend logic
  README.md       # This file
```

## Getting started locally

1. **Install Node.js** – The server requires Node.js (v16 or later). You can download it from [nodejs.org](https://nodejs.org/). No additional packages need to be installed.

2. **Clone or extract the repository** – Place the contents of `wrestling-predictions-app` into a folder on your machine.

3. **Run the server** – From a terminal in the project root:
   ```sh
   node server.js
   ```
   The server will start on port `3000` and create `data.json` if it doesn’t exist. Sample data includes one admin account.

4. **Open the app** – In a browser navigate to `http://localhost:3000`. You should see the login/registration page.

5. **Create an account** – Use the registration form to create a new user account for yourself. The admin account (`admin`/`admin`) is available for administrative tasks; for security you should change its password by editing `data.json` or deleting and re‑registering a new admin user.

6. **Explore** – After logging in you can view events and submit predictions. As an admin you can create events, add matches and record results. When results are recorded, points are awarded automatically and leaderboards are updated in real time.

## Deployment suggestions

The application is designed to be run locally or on any Node‑capable hosting provider. Because it uses only built‑in modules and file‑based storage, it can be deployed on free services such as:

* **Glitch** – Import the project into [glitch.com](https://glitch.com/), set the project to use `node server.js` as the start command, and your app will be accessible at a public URL.
* **Render or Railway free tier** – Create a new Node service, upload the code and set the start command to `node server.js`. Ensure the platform uses persistent storage or mount `data.json` to preserve data between restarts.
* **Repl.it** – Start a new Node.js repl and upload the project files. Repl.it provides persistent filesystem storage and a public URL.

If you prefer to serve the frontend on a static host (e.g. GitHub Pages) and run the backend separately, you can configure the `apiBase` in `public/script.js` to point to your hosted API domain.

## Customisation

This project can be extended in many ways, for example:

* Use a proper database (e.g. SQLite, PostgreSQL) instead of a JSON file for greater scalability.
* Add authentication using JWTs or sessions with expiration.
* Enable editing of predictions until a cutoff time (e.g. when the PPV starts).
* Add profile pages and stats tracking across multiple events.

Feel free to customise and enhance the app to suit your needs!