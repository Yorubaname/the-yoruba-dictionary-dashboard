"use strict";

/* Blocks the page with a talking drum while it waits for the API, so nobody saves twice or edits a form
   halfway through a save. Requests sent with { background: true } don't block: they run while people type. */
angular.module("CommonModule")
  .factory("busyOverlay", [
    "$window",
    "$document",
    function ($window, $document) {
      var SETTLE_MS = 100; // keeps the page blocked between the steps of one action, such as save then publish
      var GIVE_UP_MS = 60000; // never lock someone out because the server didn't answer
      var pending = {};
      var nextId = 0;
      var settleTimer = null;
      var giveUpTimer = null;

      function show(on) {
        $document.find("body").toggleClass("page-busy", on);
        $document.find("#busy-overlay").attr("aria-hidden", on ? "false" : "true");
      }

      function isBlocked() {
        return $document.find("body").hasClass("page-busy");
      }

      function clear() {
        pending = {};
        show(false);
      }

      // Stops typing without moving the cursor. Browser shortcuts such as reload still work; paste, cut and undo don't.
      $document[0].addEventListener("keydown", function (event) {
        if (!isBlocked()) return;
        var shortcut = (event.ctrlKey || event.metaKey) && !/^[vxzy]$|^Enter$/i.test(event.key);
        if (shortcut || /^F\d+$/.test(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
      }, true);

      return {
        isBlocked: isBlocked,
        // Blocks the page and returns the function that releases it. Calling that twice is harmless.
        block: function () {
          var id = ++nextId;
          pending[id] = true;
          $window.clearTimeout(settleTimer);
          $window.clearTimeout(giveUpTimer);
          giveUpTimer = $window.setTimeout(clear, GIVE_UP_MS);
          show(true);
          return function () {
            if (!pending[id]) return;
            delete pending[id];
            if (Object.keys(pending).length) return;
            $window.clearTimeout(giveUpTimer);
            settleTimer = $window.setTimeout(clear, SETTLE_MS);
          };
        }
      };
    }
  ])
  .factory("busyInterceptor", [
    "$q",
    "busyOverlay",
    function ($q, busyOverlay) {
      function release(config) {
        if (config && config.releasePage) config.releasePage();
      }
      return {
        request: function (config) {
          if (/\/v1\//.test(config.url) && !config.background) config.releasePage = busyOverlay.block();
          return config;
        },
        response: function (response) {
          release(response.config);
          return response;
        },
        responseError: function (rejection) {
          release(rejection && rejection.config);
          return $q.reject(rejection);
        }
      };
    }
  ])
  .config(["$httpProvider", function ($httpProvider) {
    $httpProvider.interceptors.push("busyInterceptor");
  }]);
