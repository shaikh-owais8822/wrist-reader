WristReader 1.1
===============

Files
-----
- index.html : page structure
- style.css  : phone and watch styling
- app.js     : Firebase upload/download, reader, auto-scroll and controls

Setup
-----
1. Keep all three files in the same folder.
2. Open app.js and verify DB_URL:
   https://wrist-reader-default-rtdb.firebaseio.com
3. Host the folder on a web server or open it in your Tizen Web application.
4. Open index.html on the phone for sender mode.
5. Open index.html#watch on the Galaxy Watch for reader mode.

Firebase path
-------------
The app reads and writes:
  /latest_screenshot.json

Important security note
-----------------------
This version uses the same unauthenticated Firebase REST approach as your prototype.
It does not configure Firebase security rules or authentication. Do not leave the
database publicly readable/writable for real personal screenshots. Before daily use,
configure Firebase Authentication and restrictive Realtime Database rules, then
update the app to send the required auth token.

Compatibility notes
-------------------
The JavaScript avoids modern syntax such as let/const, arrow functions, fetch and
async/await to improve compatibility with older Tizen Web runtimes. Test on the
actual Galaxy Watch 3, because rotary bezel event behavior can vary by Tizen build.
