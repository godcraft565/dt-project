# PawMatch

A website that helps adopters find pets that suit their lifestyle, and helps shelters manage listings and applications. Shelters make the final adoption decision; PawMatch only offers guidance.

## Status

- **Part A (foundation): complete.**
- **Part B (adopters, discovery, matching): complete for the demo.**
- **Part C (shelter dashboard, applications, access control): complete for the demo.** Not yet tested in a running server or browser (see Testing).

## Architecture

- **Frontend:** plain HTML, CSS, and JavaScript in `frontend/`.
- **Backend:** Python with FastAPI in `backend/`. It serves the API, uploaded photos, and the frontend.
- **Storage (demo):** `backend/store.py` keeps users, sessions, profiles, shelter listings, and applications in `backend/data/db.json`. Demo pets are in `backend/sample_pets.json`. Uploaded photos go to `backend/uploads/`.
- **Planned:** Firebase Authentication, Firestore, and Firebase Storage. This swap has not been made.

## Run it locally

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Open http://127.0.0.1:8000.

## Try the main flows

1. **Shelter:** register with the "shelter" option, then add a listing on the dashboard. Optionally attach a JPEG, PNG, or WebP photo under 2 MB.
2. **Adopter:** register with the "adopter" option, complete the profile, and open the new listing from Browse pets. Submit an application (at least 10 characters). Re-submitting for the same pet while it's open is refused.
3. **Shelter:** on the dashboard, change the application to "Reviewing" or "Contact requested" and save.
4. **Adopter:** refresh your profile page to see the new status under My applications.
5. **Access checks:** a shelter can't open or edit another shelter's listing (403). Adopters can't reach the shelter API (403). Demo listings can't be edited or take applications.

## Rules built into Part C

- **Listings:** every field is validated on the server. Descriptions must be 10 to 500 characters.
- **Photos:** only JPEG, PNG, and WebP up to 2 MB. The server also checks the file's first bytes, so a renamed file is refused.
- **Applications:** one open application per adopter per pet. Only pets marked "available" accept applications. Shelters see adopter contact details only for applications to their own pets, and adopters see only the status and their own message.
- **Decisions:** nothing is approved or rejected automatically. The match score is never used for application decisions.

## Demo limitations (read before showing this to anyone)

- Accounts, sessions, and listings are stored in a local JSON file, and session tokens sit in the browser's localStorage. This is fine for a demo, not for real users.
- Photos are stored on the local server, not in Firebase Storage.
- There is no email verification, password reset, or shelter-verification step.
- A shelter's organisation is the account name it registered with. Several staff accounts per shelter are not supported.
- Shelters can't see the adopter's match score, and that is deliberate.

## Testing

Part C's server code was checked for syntax, but its endpoints have not been run. To test: install the requirements, start the server, and walk through the flows above. A script that runs the same steps through FastAPI's test client would be a good next addition.

## How the lifestyle match works

`backend/matching.py` scores five factors. Each scores 0 to 1, and the weights make 100 points:

| Factor | Weight | What it checks |
|---|---|---|
| Housing | 25 | Pets that need a house or yard need one, or outdoor access. |
| Time and activity | 25 | Half activity-level match, half whether you have the care time the pet needs. |
| Budget | 15 | Your monthly budget band compared with the pet's typical care-cost band. |
| Experience | 15 | Whether your experience meets what the pet needs. |
| Species and size | 20 | Your preferred animal and sizes. |

A critical mismatch (housing, or too little care time) caps the score at 40. Scores of 75 and above read as a strong fit, 55 and above as a good fit, and below that as possible concerns. The result is illustrative only. It is not a validated measure, and it does not predict adoption success.

## Configuration

Copy `.env.example` to `.env` when you add Firebase. Never commit `.env` or service-account keys. `.gitignore` excludes `.env`, `secrets/`, `backend/data/`, and `backend/uploads/`.

## Next steps

- Replace the demo storage and sessions with Firebase Authentication, Firestore, and Storage.
- Add an automated test script for the API.
- Review the layout on a real phone and desktop, and tune the match weights with a few real profiles.

## Quick start on Windows

To start PawMatch after setup, double-click `Start PawMatch.bat` from File Explorer. It opens the local site at http://127.0.0.1:8000 and keeps the server running in a console window. Close that console window when you are finished.

The full app is served by FastAPI. Do not use VS Code's Go Live for the complete app; Go Live is only a static preview and does not provide the `/api` routes.

## Public demo hosting

`render.yaml` prepares a Render web service. The service needs the project in a Git repository connected to Render before it can create a public `onrender.com` address.

The current app stores accounts, listings, applications, and uploaded photos in local files. A free Render service has temporary local storage and can discard those files when it restarts, redeploys, or spins down. Use this as a demo with test information only. Connect persistent hosted storage before collecting real user data.
