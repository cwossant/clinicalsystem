# MediSlot

MediSlot is a browser-based clinical scheduling prototype. Patients can book, reschedule, or cancel visits. Clinic staff can review appointments, manage providers, and view schedule and activity summaries.

[Open the live demo](https://clinicalsystem-eta.vercel.app/)

## Try it locally

Serve the repository with any static web server. With Python 3 installed, run the following from the project root and open `http://localhost:8000/`.

```sh
python3 -m http.server 8000
```

Choose **Patient** or **Staff** on the sign-in screen to explore each side. The demo stores appointments and accounts in browser local storage. Use sample data when trying it out.

| Page | Purpose |
| --- | --- |
| [index.html](index.html) | Entry point and demo sign-in |
| [patient.html](patient.html) | Booking and patient account |
| [admin.html](admin.html) | Staff dashboard and scheduling |
| [js/store.js](js/store.js) | Demo records, session state, and local storage |
