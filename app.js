
(function () {
    "use strict";

    var DB_URL = "https://wrist-reader-default-rtdb.firebaseio.com";

    var META_ENDPOINT = DB_URL + "/library-metadata.json";
    var IMAGE_ENDPOINT = DB_URL + "/library-images/";

    var TARGET_WIDTH = 360;
    var MAX_IMAGE_HEIGHT = 12000;
    var JPEG_QUALITY = 0.82;
    var REQUEST_TIMEOUT_MS = 20000;
    var MAX_IMAGES = 10;

    var MAX_SPEED = 10;
    var PIXELS_PER_SECOND_PER_LEVEL = 12;

    var phoneView = document.getElementById("phone-view");
    var watchShell = document.getElementById("watch-shell");

    var libraryView = document.getElementById("library-view");
    var libraryList = document.getElementById("library-list");
    var libraryStatus = document.getElementById("library-status");

    var watchWait = document.getElementById("watch-wait");
    var watchStatus = document.getElementById("watch-status");

    var readerView = document.getElementById("reader-view");
    var targetImg = document.getElementById("target-img");
    var speedLabel = document.getElementById("speed-label");

    var phoneStatus = document.getElementById("phone-status");
    var phonePreview = document.getElementById("phone-preview");
    var phoneFile = document.getElementById("phone-file");
    var imageTitle = document.getElementById("image-title");
    var uploadList = document.getElementById("upload-list");

    var scrollSpeed = 0;
    var savedSpeed = 2;
    var exactScrollY = 0;

    var animationFrame = null;
    var previousFrameTime = 0;

    var lastTapTime = 0;
    var tapTimer = null;
    var wheelCooldown = false;

    var libraryLoading = false;

    function setStatus(element, message, color) {
        if (!element) return;

        element.textContent = message;

        if (color) {
            element.style.color = color;
        }
    }

    function requestJson(method, url, data, callback) {
        var xhr = new XMLHttpRequest();

        xhr.open(method, url, true);
        xhr.setRequestHeader("Content-Type", "application/json");
        xhr.timeout = REQUEST_TIMEOUT_MS;

        xhr.onload = function () {
            if (xhr.status < 200 || xhr.status >= 300) {
                callback(new Error("Firebase error: " + xhr.status));
                return;
            }

            var result;

            try {
                result = xhr.responseText ?
                    JSON.parse(xhr.responseText) : null;
            } catch (error) {
                callback(new Error("Invalid Firebase response."));
                return;
            }

            callback(null, result);
        };

        xhr.onerror = function () {
            callback(new Error("Network error. Check your internet connection."));
        };

        xhr.ontimeout = function () {
            callback(new Error("Request timed out. Please try again."));
        };

        xhr.send(data === null ? null : JSON.stringify(data));
    }

    /* PHONE MODE */

    function showPhoneMode() {
        stopAutoScroll();

        watchShell.style.display = "none";
        phoneView.style.display = "block";

        loadPhoneLibrary();
    }

    function uploadScreenshot(file) {
        if (!file) return;

        var title = imageTitle.value.trim();

        if (!title) {
            setStatus(phoneStatus, "Please enter a screenshot title.", "#ff5252");
            imageTitle.focus();
            phoneFile.value = "";
            return;
        }

        if (file.type && file.type.indexOf("image/") !== 0) {
            setStatus(phoneStatus, "Please choose an image file.", "#ff5252");
            phoneFile.value = "";
            return;
        }

        setStatus(phoneStatus, "Checking your library...", "#ffab40");

        requestJson("GET", META_ENDPOINT, null, function (error, library) {
            if (error) {
                setStatus(phoneStatus, error.message, "#ff5252");
                return;
            }

            var count = library ? Object.keys(library).length : 0;

            if (count >= MAX_IMAGES) {
                setStatus(
                    phoneStatus,
                    "Your library is full. Maximum " + MAX_IMAGES + " screenshots.",
                    "#ff5252"
                );
                return;
            }

            compressAndUpload(file, title);
        });
    }

    function compressAndUpload(file, title) {
        setStatus(phoneStatus, "Loading and compressing image...", "#ffab40");

        var image = new Image();
        var objectUrl = URL.createObjectURL(file);

        image.onerror = function () {
            URL.revokeObjectURL(objectUrl);

            setStatus(
                phoneStatus,
                "Could not read this image. Try another image.",
                "#ff5252"
            );
        };

        image.onload = function () {
            try {
                var scale = TARGET_WIDTH / image.width;
                var outputHeight = Math.max(1, Math.round(image.height * scale));

                if (outputHeight > MAX_IMAGE_HEIGHT) {
                    scale = MAX_IMAGE_HEIGHT / image.height;
                    outputHeight = MAX_IMAGE_HEIGHT;
                }

                var outputWidth = Math.max(1, Math.round(image.width * scale));

                var canvas = document.createElement("canvas");
                canvas.width = outputWidth;
                canvas.height = outputHeight;

                var context = canvas.getContext("2d");

                if (!context) {
                    throw new Error("Canvas is unavailable.");
                }

                context.fillStyle = "#000";
                context.fillRect(0, 0, outputWidth, outputHeight);

                context.drawImage(
                    image,
                    0,
                    0,
                    outputWidth,
                    outputHeight
                );

                var compressedData;

                try {
                    compressedData = canvas.toDataURL(
                        "image/jpeg",
                        JPEG_QUALITY
                    );
                } catch (canvasError) {
                    throw new Error("Image is too large to process.");
                }

                canvas.width = 1;
                canvas.height = 1;

                URL.revokeObjectURL(objectUrl);

                phonePreview.src = compressedData;
                phonePreview.style.display = "inline-block";

                saveToFirebase(compressedData, title);

            } catch (error) {
                URL.revokeObjectURL(objectUrl);

                setStatus(
                    phoneStatus,
                    error.message || "Could not process image.",
                    "#ff5252"
                );
            }
        };

        image.src = objectUrl;
    }

    function saveToFirebase(imageData, title) {
        var imageId = "img_" +
            new Date().getTime() + "_" +
            Math.floor(Math.random() * 100000);

        setStatus(phoneStatus, "Uploading screenshot...", "#ffab40");

        var imagePayload = {
            image: imageData
        };

        var metadataPayload = {
            title: title,
            updatedAt: new Date().getTime()
        };

        var imageUrl = IMAGE_ENDPOINT + imageId + ".json";

        requestJson("PUT", imageUrl, imagePayload, function (error) {
            if (error) {
                setStatus(phoneStatus, error.message, "#ff5252");
                return;
            }

            var metadataUrl = DB_URL +
                "/library-metadata/" + imageId + ".json";

            requestJson("PUT", metadataUrl, metadataPayload, function (metaError) {
                if (metaError) {
                    setStatus(
                        phoneStatus,
                        "Image uploaded, but saving its title failed: " +
                        metaError.message,
                        "#ff5252"
                    );
                    return;
                }

                setStatus(
                    phoneStatus,
                    "Successfully uploaded: " + title,
                    "#69f0ae"
                );

                imageTitle.value = "";
                phoneFile.value = "";

                loadPhoneLibrary();
            });
        });
    }

    /* WATCH LIBRARY */

    /* PHONE SAVED SCREENSHOTS */

    function loadPhoneLibrary() {
        setStatus(uploadList, "Loading saved screenshots...", "#aaa");

        requestJson("GET", META_ENDPOINT, null, function (error, library) {
            if (error) {
                setStatus(uploadList, error.message, "#ff5252");
                return;
            }

            uploadList.innerHTML = "";

            if (!library || Object.keys(library).length === 0) {
                uploadList.textContent = "No saved screenshots yet.";
                return;
            }

            var items = [];

            for (var id in library) {
                if (
                    Object.prototype.hasOwnProperty.call(library, id) &&
                    library[id] &&
                    library[id].title
                ) {
                    items.push({
                        id: id,
                        title: library[id].title,
                        updatedAt: library[id].updatedAt || 0
                    });
                }
            }

            items.sort(function (a, b) {
                return b.updatedAt - a.updatedAt;
            });

            for (var i = 0; i < items.length; i++) {
                createPhoneLibraryItem(items[i]);
            }
        });
    }

    function createPhoneLibraryItem(item) {
        var row = document.createElement("div");
        row.className = "phone-library-item";

        var title = document.createElement("span");
        title.className = "phone-library-title";
        title.textContent = item.title;

        var deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function () {
            deletePhoneScreenshot(item);
        });

        row.appendChild(title);
        row.appendChild(deleteButton);
        uploadList.appendChild(row);
    }

    function deletePhoneScreenshot(item) {
        var confirmed = window.confirm(
            'Delete "' + item.title + '" permanently?'
        );

        if (!confirmed) return;

        setStatus(phoneStatus, "Deleting " + item.title + "...", "#ffab40");

        var metadataUrl = DB_URL +
            "/library-metadata/" + encodeURIComponent(item.id) + ".json";

        var imageUrl = IMAGE_ENDPOINT +
            encodeURIComponent(item.id) + ".json";

        // Delete metadata first.
        requestJson("DELETE", metadataUrl, null, function (metaError) {
            if (metaError) {
                setStatus(phoneStatus, metaError.message, "#ff5252");
                return;
            }

            // Then delete the actual image.
            requestJson("DELETE", imageUrl, null, function (imageError) {
                loadPhoneLibrary();

                if (imageError) {
                    setStatus(
                        phoneStatus,
                        "Screenshot removed from library, but image cleanup failed.",
                        "#ff5252"
                    );
                    return;
                }

                setStatus(
                    phoneStatus,
                    "Deleted: " + item.title,
                    "#69f0ae"
                );
            });
        });
    }

    function showWatchMode() {
        phoneView.style.display = "none";
        watchShell.style.display = "block";

        showLibrary();
        loadLibrary();
    }

    function showLibrary() {
        stopAutoScroll();

        scrollSpeed = 0;

        readerView.style.display = "none";
        watchWait.style.display = "none";
        libraryView.style.display = "flex";
    }

    function loadLibrary() {
        if (libraryLoading) return;

        libraryLoading = true;

        setStatus(libraryStatus, "Loading your screenshots...", "#aaa");

        requestJson("GET", META_ENDPOINT, null, function (error, library) {
            libraryLoading = false;

            if (error) {
                setStatus(libraryStatus, error.message, "#ff5252");
                return;
            }

            renderLibrary(library);
        });
    }

    function renderLibrary(library) {
        libraryList.innerHTML = "";

        if (!library || Object.keys(library).length === 0) {
            setStatus(
                libraryStatus,
                "Your library is empty. Upload screenshots from your phone.",
                "#aaa"
            );

            libraryList.appendChild(libraryStatus);
            return;
        }

        var items = [];

        for (var id in library) {
            if (Object.prototype.hasOwnProperty.call(library, id)) {
                if (library[id] && library[id].title) {
                    items.push({
                        id: id,
                        title: library[id].title,
                        updatedAt: library[id].updatedAt || 0
                    });
                }
            }
        }

        items.sort(function (a, b) {
            return b.updatedAt - a.updatedAt;
        });

        if (items.length === 0) {
            setStatus(libraryStatus, "No screenshots found.", "#aaa");
            libraryList.appendChild(libraryStatus);
            return;
        }

        for (var i = 0; i < items.length; i++) {
            createLibraryButton(items[i]);
        }
    }

    function createLibraryButton(item) {
        var button = document.createElement("button");

        button.type = "button";
        button.className = "library-item";
        button.textContent = item.title;

        button.addEventListener("click", function () {
            openLibraryItem(item.id, item.title);
        });

        libraryList.appendChild(button);
    }

    function openLibraryItem(imageId, title) {
        libraryView.style.display = "none";
        readerView.style.display = "none";
        watchWait.style.display = "flex";

        setStatus(watchStatus, "Loading " + title + "...", "#aaa");

        var imageUrl = IMAGE_ENDPOINT + imageId + ".json";

        requestJson("GET", imageUrl, null, function (error, data) {
            if (error) {
                setStatus(watchStatus, error.message, "#ff5252");
                return;
            }

            if (!data || !data.image) {
                setStatus(watchStatus, "Screenshot not found.", "#ff5252");
                return;
            }

            displayScreenshot(data.image);
        });
    }

    function displayScreenshot(imageData) {
        targetImg.onload = function () {
            watchWait.style.display = "none";
            libraryView.style.display = "none";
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
            setStatus(
                watchStatus,
                "The screenshot could not be displayed.",
                "#ff5252"
            );

            readerView.style.display = "none";
            watchWait.style.display = "flex";
        };

        targetImg.src = imageData;
    }

    function returnToLibrary() {
        scrollSpeed = 0;
        stopAutoScroll();

        showLibrary();
        setStatus(libraryStatus, "Select a screenshot.", "#aaa");
    }

    /* READER CONTROLS */

    function updateSpeedLabel() {
        if (scrollSpeed === 0) {
            speedLabel.textContent = "Paused";
            speedLabel.style.color = "#aaa";
        } else {
            speedLabel.textContent =
                (scrollSpeed > 0 ? "+" : "") + scrollSpeed + "x";

            speedLabel.style.color = "#00e5ff";
        }
    }

    function changeSpeed(delta) {
        scrollSpeed = Math.max(
            -MAX_SPEED,
            Math.min(MAX_SPEED, scrollSpeed + delta)
        );

        if (scrollSpeed !== 0) {
            savedSpeed = scrollSpeed;
        }

        updateSpeedLabel();

        if (scrollSpeed !== 0) {
            startAutoScroll();
        }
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

            var pixelsPerSecond =
                scrollSpeed * PIXELS_PER_SECOND_PER_LEVEL;

            exactScrollY += pixelsPerSecond * elapsed / 1000;

            var maxScroll = Math.max(
                0,
                readerView.scrollHeight - readerView.clientHeight
            );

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

            var isFitWidth =
                targetImg.className.indexOf("fit-width") !== -1;

            targetImg.className = isFitWidth ?
                "fit-screen" : "fit-width";

            exactScrollY = readerView.scrollTop;

            if (event && event.preventDefault) {
                event.preventDefault();
            }

        } else {
            if (tapTimer) {
                window.clearTimeout(tapTimer);
            }

            tapTimer = window.setTimeout(function () {
                tapTimer = null;
                togglePause();
            }, 300);
        }

        lastTapTime = now;
    }

    /* EVENTS */

    phoneFile.addEventListener("change", function (event) {
        var files = event.target.files;

        if (files && files.length > 0) {
            uploadScreenshot(files[0]);
        } else {
            phoneFile.value = "";
        }
    });

    document.getElementById("btn-refresh").addEventListener(
        "click",
        loadLibrary
    );

    document.getElementById("btn-back-library").addEventListener(
        "click",
        returnToLibrary
    );

    document.getElementById("btn-slower").addEventListener(
        "click",
        function (event) {
            event.stopPropagation();
            changeSpeed(-1);
        }
    );

    document.getElementById("btn-faster").addEventListener(
        "click",
        function (event) {
            event.stopPropagation();
            changeSpeed(1);
        }
    );

    document.getElementById("hud-bottom").addEventListener(
        "click",
        returnToLibrary
    );

    if ("ontouchstart" in window) {
        targetImg.addEventListener("touchend", handleImageTap, false);
    } else {
        targetImg.addEventListener("click", handleImageTap, false);
    }

    document.addEventListener("rotarydetent", function (event) {
        if (
            readerView.style.display === "block" &&
            event.detail
        ) {
            changeSpeed(event.detail.direction === "CW" ? 1 : -1);
        }
    }, false);

    window.addEventListener("wheel", function (event) {
        if (
            readerView.style.display !== "block" ||
            wheelCooldown
        ) {
            return;
        }

        wheelCooldown = true;

        changeSpeed(event.deltaY > 0 ? 1 : -1);

        window.setTimeout(function () {
            wheelCooldown = false;
        }, 120);
    }, { passive: true });

    function initMode() {
        if (window.location.hash === "#watch") {
            showWatchMode();
        } else {
            showPhoneMode();
        }
    }

    window.addEventListener("hashchange", initMode);

    window.addEventListener("beforeunload", function () {
        stopAutoScroll();

        if (tapTimer) {
            window.clearTimeout(tapTimer);
        }
    });

    initMode();

}());
