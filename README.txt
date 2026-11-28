# WristReader 2.0

**Your personal screenshot library, accessible right from your Samsung Galaxy Watch 3.**

WristReader is a lightweight web application that lets you upload screenshots from your phone and read them on your Samsung Galaxy Watch 3. Version 2.0 introduces a screenshot library, allowing you to save multiple images, give each one a title, and choose which screenshot to read directly from your watch.

## What's New in Version 2.0

- **Multiple screenshots:** Store up to 10 screenshots in your personal library.
- **Custom titles:** Give every screenshot a title, such as Physics Notes or To-Do List.
- **Watch library:** Browse saved screenshot titles directly on your Galaxy Watch.
- **One-tap selection:** Select a title to open its screenshot in the reader.
- **Delete screenshots:** Remove saved screenshots from the phone interface.
- **Improved navigation:** Switch between the library and screenshot reader.
- **Original reading controls:** Retains scrolling, speed adjustment, and display modes.

## Features

### Phone Interface
- Upload screenshots from your phone.
- Add a custom title before uploading.
- Automatically resize and compress images.
- View your saved screenshots.
- Delete screenshots you no longer need.
- Maximum library capacity: 10 screenshots.

### Galaxy Watch Interface
- Browse your screenshot library.
- Select a screenshot by tapping its title.
- Read long screenshots on the watch.
- Return to the library whenever you want.
- Refresh the library to load updated content.

### Reader Controls

| Control | Action |
|---|---|
| Single tap | Pause / Resume scrolling |
| Double tap | Toggle display mode |
| + button | Increase scrolling speed |
| − button | Decrease scrolling speed |
| Rotary bezel / detent | Adjust scrolling speed |
| Back to library | Return to saved screenshots |

## How It Works

1. Open WristReader on your phone.
2. Enter a title for your screenshot.
3. Select an image from your gallery.
4. Wait for the upload to finish.
5. Open WristReader on your Galaxy Watch 3.
6. Browse your saved screenshot titles.
7. Tap a title to start reading.

## Technology Stack

- HTML5
- CSS3
- JavaScript
- Firebase Realtime Database
- GitHub Pages

WristReader 2.0 uses Firebase Realtime Database to store screenshot metadata and image data.

Images are resized and compressed before being stored as Base64 data URLs.

### Image Processing Settings

| Setting | Value |
|---|---|
| Target image width | 360 px |
| Maximum image height | 12,000 px |
| JPEG quality | 0.82 |
| Maximum screenshots | 10 |
| Storage format | Base64 JPEG |

## Installation and Development

Clone the repository:

```bash
git clone https://github.com
