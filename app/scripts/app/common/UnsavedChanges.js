"use strict";

/* Asks before unsaved form changes are lost: on closing or refreshing the tab (the browser shows its own
   message), and on moving to another dashboard page. A form registers with track(). */
angular.module("CommonModule").factory("unsavedChanges", [
  "$rootScope",
  "$window",
  "$document",
  "$localStorage",
  function ($rootScope, $window, $document, $localStorage) {
    var MESSAGE = "Your changes are not saved. Leave without saving them?";
    var getData = null; // the form being edited, if any
    var saved = null; // its data as loaded or last saved; null until the editor first touches the page

    // Empty fields count as missing, and publishing isn't an edit. The form's $dirty can't be used:
    // the word form's directives set it on load.
    function snapshot() {
      return JSON.stringify(JSON.parse(angular.toJson(getData() || {}), function (key, value) {
        return value === "" || value === null || key === "state" || key === "indexed" ? undefined : value;
      }));
    }

    function isDirty() {
      return !!getData && saved !== null && snapshot() !== saved;
    }

    function markSaved() {
      if (getData) saved = snapshot();
    }

    // For newly loaded data. The form's directives add missing fields at times of their own, so the starting
    // point is taken at the editor's first click or keystroke, before it changes anything (capture phase).
    function reset() {
      saved = null;
    }
    ["click", "keydown", "input", "change"].forEach(function (name) {
      $document[0].addEventListener(name, function () {
        if (saved === null) markSaved();
      }, true);
    });

    function confirmLeave() {
      return !isDirty() || $window.confirm(MESSAGE);
    }

    $window.addEventListener("beforeunload", function (event) {
      if (!isDirty()) return;
      event.preventDefault();
      event.returnValue = "";
    });

    $rootScope.$on("$stateChangeStart", function (event) {
      // Once the session has ended there is no way to save, so don't hold up the login page.
      if (event.defaultPrevented || !$localStorage.isAuthenticated) return;
      if (!confirmLeave()) event.preventDefault();
    });

    return {
      isDirty: isDirty,
      markSaved: markSaved,
      reset: reset,
      confirmLeave: confirmLeave,
      track: function (scope, fn) {
        getData = fn;
        saved = null;
        scope.$on("$destroy", function () {
          // The next page's form may already have registered itself.
          if (getData === fn) getData = null;
        });
      },
      // For changes the page makes by itself, which are not the editor's.
      quietly: function (change) {
        var wasDirty = isDirty();
        change();
        if (!wasDirty && saved !== null) markSaved();
      }
    };
  }
]);
