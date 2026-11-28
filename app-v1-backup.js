(function () {
    "use strict";

    var DB_URL = "https://wrist-reader-default-rtdb.firebaseio.com";
    var ENDPOINT = DB_URL + "/latest_screenshot.json";

    var TARGET_WIDTH = 360;
    var MAX_IMAGE_HEIGHT = 12000;
    var JPEG_QUALITY = 0.82;
    var POLL_INTERVAL_MS = 5000;
    var REQUEST_TIMEOUT_MS = 20000;
    var MAX_SPEED = 10;
    var PIXELS_PER_SECOND_PER_LEVEL = 12;

    var phoneView = document.getElementById("phone-view");
    var watchShell = document.getElementById("watch-shell");
    var watchWait = document.getElementById("watch-wait");
    var watchStatus = document.getElementById("watch-status");
    var readerView = document.getElementById("reader-view");
    var targetImg = document.getElementById("target-img");
    var speedLabel = document.getElementById("speed-label");
    var phoneStatus = document.getElementById("phone-status");
    var phonePreview = document.getElementById("phone-preview");
    var phoneFile = document.getElementById("phone-file");

    var pollTimer = null;
    var pollInProgress = false;
    var lastTimestamp = 0;
    var scrollSpeed = 0;
    var savedSpeed = 2;
    var exactScrollY = 0;
    var animationFrame = null;
    var previousFrameTime = 0;
    var lastTapTime = 0;
    var tapTimer = null;
    var wheelCooldown = false;
    var currentObjectUrl = null;

    function setStatus(element, message, color) {
        if (!element) return;
        element.textContent = message;
        if (color) element.style.color = color;
    }

    function showPhoneMode() {
        stopPolling();
        stopAutoScroll();
        watchShell.style.display = "none";
        phoneView.style.display = "block";
    }

    function showWatchMode() {
        phoneView.style.display = "none";
        watchShell.style.display = "block";
        watchWait.style.display = "flex";
        readerView.style.display = "none";
        startPolling();
        fetchLatestScreenshot();
    }

    function initMode() {
        if (window.location.hash === "#watch") {
            showWatchMode();
        } else {
            showPhoneMode();
        }
    }

    function startPolling() {
        if (pollTimer) return;
        pollTimer = window.setInterval(function () {
            if (document.hidden !== true) fetchLatestScreenshot();
        }, POLL_INTERVAL_MS);
    }

    function stopPolling() {
        if (pollTimer) {
            window.clearInterval(pollTimer);
            pollTimer = null;
        }
    }

    function uploadScreenshot(file) {
        if (!file) return;

        if (file.type && file.type.indexOf("image/") !== 0) {
            setStatus(phoneStatus, "Please choose an image file.", "#ff5252");
            return;
        }

        setStatus(phoneStatus, "Loading and compressing image...", "#ffab40");

        var image = new Image();
        var objectUrl = URL.createObjectURL(file);

        image.onerror = function () {
            URL.revokeObjectURL(objectUrl);
            setStatus(phoneStatus, "Could not read this image. Try another image.", "#ff5252");
        };

        image.onload = function () {
            try {
                var scale = TARGET_WIDTH / image.width;
                var outputHeight = Math.max(1, Math.round(image.height * scale));

                /* Keep very tall screenshots within safer mobile canvas limits. */
                if (outputHeight > MAX_IMAGE_HEIGHT) {
                    scale = MAX_IMAGE_HEIGHT / image.height;
                    outputHeight = MAX_IMAGE_HEIGHT;
                }

                var outputWidth = Math.max(1, Math.round(image.width * scale));
                var canvas = document.createElement("canvas");
                canvas.width = outputWidth;
                canvas.height = outputHeight;

                var context = canvas.getContext("2d");
                if (!context) throw new Error("Canvas is unavailable.");

                context.fillStyle = "#000";
                context.fillRect(0, 0, outputWidth, outputHeight);
                context.drawImage(image, 0, 0, outputWidth, outputHeight);

                var compressedData;
                try {
                    compressedData = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
                } catch (canvasError) {
                    throw new Error("Image is too large to process on this phone.");
                }

                canvas.width = 1;
                canvas.height = 1;
                URL.revokeObjectURL(objectUrl);

                phonePreview.src = compressedData;
                phonePreview.style.display = "inline-block";
                setStatus(phoneStatus, "Uploading screenshot...", "#ffab40");

                var payload = JSON.stringify({
                    image: compressedData,
                    updatedAt: new Date().getTime()
                });

                var xhr = new XMLHttpRequest();
                xhr.open("PUT", ENDPOINT, true);
                xhr.setRequestHeader("Content-Type", "application/json");
                xhr.timeout = REQUEST_TIMEOUT_MS;

                xhr.onload = function () {
                    if (xhr.status >= 200 && xhr.status < 300) {
                        setStatus(phoneStatus, "Sent! Open WristReader on your watch.", "#69f0ae");
                    } else {
                        setStatus(phoneStatus, "Upload failed (" + xhr.status + "): " + xhr.responseText, "#ff5252");
                    }
                };

                xhr.onerror = function () {
                    setStatus(phoneStatus, "Network error. Check the phone's internet connection.", "#ff5252");
                };

                xhr.ontimeout = function () {
                    setStatus(phoneStatus, "Upload timed out. Try again on a stable connection.", "#ff5252");
                };

                xhr.send(payload);
            } catch (error) {
                URL.revokeObjectURL(objectUrl);
                setStatus(phoneStatus, error.message || "Could not process this image.", "#ff5252");
            }
        };

        image.src = objectUrl;
    }

    function fetchLatestScreenshot() {
        if (pollInProgress) return;
        pollInProgress = true;

        var xhr = new XMLHttpRequest();
        xhr.open("GET", ENDPOINT + "?t=" + new Date().getTime(), true);
        xhr.timeout = REQUEST_TIMEOUT_MS;

        xhr.onload = function () {
            pollInProgress = false;

            if (xhr.status < 200 || xhr.status >= 300) {
                setStatus(watchStatus, "Sync error (" + xhr.status + "). Check Firebase rules.", "#ff5252");
                return;
            }

            var data;
            try {
                data = JSON.parse(xhr.responseText);
            } catch (error) {
                setStatus(watchStatus, "Firebase returned invalid data.", "#ff5252");
                return;
            }

            if (!data || !data.image) {
                setStatus(watchStatus, "No screenshot uploaded yet. Send one from your phone.", "#aaa");
                return;
            }

            if (data.updatedAt !== lastTimestamp) {
                lastTimestamp = data.updatedAt;
                displayScreenshot(data.image);
            } else if (readerView.style.display !== "block") {
                watchWait.style.display = "flex";
            }
        };

        xhr.onerror = function () {
            pollInProgress = false;
            setStatus(watchStatus, "Network error. Connect your watch to the internet.", "#ff5252");
        };

        xhr.ontimeout = function () {
            pollInProgress = false;
            setStatus(watchStatus, "Sync timed out. Try refreshing.", "#ff5252");
        };

        xhr.send();
    }

    function displayScreenshot(imageData) {
        targetImg.onload = function () {
            watchWait.style.display = "none";
            readerView.style.display = "block";
            readerView.scrollTop = 0;
            exactScrollY = 0;
            scrollSpeed = 0;
            savedSpeed = 2;
            targetImg.className = "fit-width";
            updateSpeedLabel();
            startAutoScroll();
        };

        targetImg.onerror = function () {
            setStatus(watchStatus, "The downloaded image could not be displayed.", "#ff5252");
            readerView.style.display = "none";
            watchWait.style.display = "flex";
        };

        targetImg.src = imageData;
    }

    function updateSpeedLabel() {
        if (scrollSpeed === 0) {
            speedLabel.textContent = "Paused";
            speedLabel.style.color = "#aaa";
        } else {
            speedLabel.textContent = (scrollSpeed > 0 ? "+" : "") + scrollSpeed + "x";
            speedLabel.style.color = "#00e5ff";
        }
    }

    function changeSpeed(delta) {
        scrollSpeed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, scrollSpeed + delta));
        if (scrollSpeed !== 0) savedSpeed = scrollSpeed;
        updateSpeedLabel();
        if (scrollSpeed !== 0) startAutoScroll();
    }

    function startAutoScroll() {
        if (animationFrame !== null) return;
        previousFrameTime = 0;
        animationFrame = window.requestAnimationFrame(autoScrollLoop);
    }

    function stopAutoScroll() {
        if (animationFrame !== null) {
            window.cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }
        previousFrameTime = 0;
    }

    function autoScrollLoop(timestamp) {
        animationFrame = null;

        if (readerView.style.display !== "block" || scrollSpeed === 0) {
            previousFrameTime = 0;
            return;
        }

        if (previousFrameTime !== 0) {
            var elapsed = Math.min(50, timestamp - previousFrameTime);
            var pixelsPerSecond = scrollSpeed * PIXELS_PER_SECOND_PER_LEVEL;
            exactScrollY += pixelsPerSecond * elapsed / 1000;

            var maxScroll = Math.max(0, readerView.scrollHeight - readerView.clientHeight);

            if (exactScrollY >= maxScroll) {
                exactScrollY = maxScroll;
                scrollSpeed = 0;
                speedLabel.textContent = "End";
                speedLabel.style.color = "#aaa";
            } else if (exactScrollY <= 0) {
                exactScrollY = 0;
                scrollSpeed = 0;
                speedLabel.textContent = "Top";
                speedLabel.style.color = "#aaa";
            }

            readerView.scrollTop = exactScrollY;
        }

        previousFrameTime = timestamp;
        if (scrollSpeed !== 0) {
            animationFrame = window.requestAnimationFrame(autoScrollLoop);
        } else {
            previousFrameTime = 0;
        }
    }

    function togglePause() {
        if (scrollSpeed !== 0) {
            savedSpeed = scrollSpeed;
            scrollSpeed = 0;
            stopAutoScroll();
        } else {
            scrollSpeed = savedSpeed || 2;
            startAutoScroll();
        }
        updateSpeedLabel();
    }

    function handleImageTap(event) {
        var now = new Date().getTime();
        var interval = now - lastTapTime;

        if (interval > 0 && interval < 300) {
            if (tapTimer) {
                window.clearTimeout(tapTimer);
                tapTimer = null;
            }
            var isFitWidth = targetImg.className.indexOf("fit-width") !== -1;
            targetImg.className = isFitWidth ? "fit-screen" : "fit-width";
            exactScrollY = readerView.scrollTop;
            if (event && event.preventDefault) event.preventDefault();
        } else {
            if (tapTimer) window.clearTimeout(tapTimer);
            tapTimer = window.setTimeout(function () {
                tapTimer = null;
                togglePause();
            }, 300);
        }

        lastTapTime = now;
    }

    function refreshFromReader() {
        scrollSpeed = 0;
        stopAutoScroll();
        readerView.style.display = "none";
        watchWait.style.display = "flex";
        setStatus(watchStatus, "Checking for the latest screenshot...", "#aaa");
        lastTimestamp = 0;
        fetchLatestScreenshot();
    }

    phoneFile.addEventListener("change", function (event) {
        var files = event.target.files;
        if (files && files.length > 0) uploadScreenshot(files[0]);
        phoneFile.value = "";
    });

    document.getElementById("btn-refresh").addEventListener("click", fetchLatestScreenshot);
    document.getElementById("btn-faster").addEventListener("click", function (event) {
        event.stopPropagation();
        changeSpeed(1);
    });
    document.getElementById("btn-slower").addEventListener("click", function (event) {
        event.stopPropagation();
        changeSpeed(-1);
    });
    document.getElementById("hud-bottom").addEventListener("click", refreshFromReader);

    if ("ontouchstart" in window) {
        targetImg.addEventListener("touchend", handleImageTap, false);
    } else {
        targetImg.addEventListener("click", handleImageTap, false);
    }

    
    document.addEventListener("rotarydetent", function (event) {
        if (readerView.style.display === "block" && event.detail) {
            changeSpeed(event.detail.direction === "CW" ? 1 : -1);
        }
    }, false);

    window.addEventListener("wheel", function (event) {
        if (readerView.style.display !== "block" || wheelCooldown) return;
        wheelCooldown = true;
        changeSpeed(event.deltaY > 0 ? 1 : -1);
        window.setTimeout(function () {
            wheelCooldown = false;
        }, 120);
    }, { passive: true });

    window.addEventListener("hashchange", initMode);

    window.addEventListener("beforeunload", function () {
        stopPolling();
        stopAutoScroll();
        if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
    });

    initMode();
}());
