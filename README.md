 # Spotless Karachi

Report it. Clean it. Prove it.

**Live app:** https://spotless-karachi.netlify.app/

Built for the "Saaf Karachi" task at CodeStorm, Hack Day Karachi.

## Problem
Garbage piles up in Karachi's streets, and extreme heat leaves families unsure where to find water or shade.

## Solution
Residents report garbage with a photo and location, volunteers clean it and upload proof, and the reporter confirms the result.

## Features
- Email and Google login, with password reset
- Garbage reports with photo and location
- Volunteers claim, release and complete clean-ups
- Reporter verification
- Status filter and progress statistics
- Heat warning with water and shade points
- Gemini suggestions for waste type, priority and recycling

## Built with
HTML, CSS, JavaScript, Firebase Authentication, Cloud Firestore, Firebase App Check and Firebase AI Logic (Gemini).

## How to use
1. Create an account or continue with Google.
2. Add a photo and area, allow location and submit the report.
3. Using a second account, claim the report and upload an "after" photo.
4. Using the first account, confirm it is clean.

## Run locally
1. Open the folder in VS Code and start `index.html` with Live Server.
2. In Firebase, enable Email/Password and Google login.
3. Publish `firestore.rules` in Firestore.
4. For Gemini, enable AI Logic and set up App Check with reCAPTCHA Enterprise.

## Notes
- The heat warning and water and shade points are managed by the project owner in Firestore.
- Gemini suggestions can be wrong. Reports are still saved if analysis is unavailable.
