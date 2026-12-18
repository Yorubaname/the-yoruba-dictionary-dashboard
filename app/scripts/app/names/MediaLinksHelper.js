'use strict';

/* Pure helpers for the Multimedia tab (YDICT-77): reordering, "does this link need confirming?",
   the announcement banner and the NEW badge. Row state lives in `$$` properties, which angular.toJson
   strips, so none of it reaches the API. */
angular.module('NamesModule').factory('MediaLinksHelper', function () {
  var BANNER_KEY = 'ydict77.mediaBannerDismissed';
  var BADGE_KEY = 'ydict77.mediaBadgeFirstSeen';
  var BADGE_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  var DISPLAY_NAMES = {
    YOUTUBE: 'YouTube',
    TIKTOK: 'TikTok',
    INSTAGRAM: 'Instagram',
    FACEBOOK: 'Facebook',
    X: 'X (Twitter)',
    IMAGE: 'Image',
    AUDIO: 'Audio file',
    VIDEO_FILE: 'Video file',
    LINK: 'Other link'
  };

  var CHOOSABLE_SOURCES = ['IMAGE', 'AUDIO', 'VIDEO_FILE', 'LINK'];

  var move = function (list, index, step) {
    var target = index + step;
    if (!Array.isArray(list) || index < 0 || index >= list.length || target < 0 || target >= list.length) {
      return;
    }
    var item = list[index];
    list[index] = list[target];
    list[target] = item;
  };

  var markSaved = function (list) {
    (list || []).forEach(function (item) {
      item.$$saved = { link: item.link, type: item.type };
    });
  };

  var needsConfirmation = function (item) {
    var inspection = item && item.$$inspection;
    if (!inspection || !inspection.render || inspection.render.kind === 'Link') {
      return false;
    }
    var saved = item.$$saved;
    return !saved || saved.link !== item.link || saved.type !== item.type;
  };

  var isConfirmed = function (item) {
    return !needsConfirmation(item) || item.$$confirmed === true;
  };

  var readStorage = function (key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  };

  var writeStorage = function (key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      // storage unavailable: carry on
    }
  };

  var showNewBadge = function (now) {
    var current = typeof now === 'number' ? now : Date.now();
    var firstSeen = parseInt(readStorage(BADGE_KEY), 10);
    if (isNaN(firstSeen)) {
      writeStorage(BADGE_KEY, String(current));
      return true;
    }
    return current - firstSeen < BADGE_DAYS_MS;
  };

  return {
    GUIDE_URL: 'https://claude.ai/artifact/Pg4VzHjvt9BchKT2MJ4pZi',
    BANNER_KEY: BANNER_KEY,
    BADGE_KEY: BADGE_KEY,
    DISPLAY_NAMES: DISPLAY_NAMES,
    CHOOSABLE_SOURCES: CHOOSABLE_SOURCES,
    move: move,
    markSaved: markSaved,
    needsConfirmation: needsConfirmation,
    isConfirmed: isConfirmed,
    isBannerDismissed: function () {
      return readStorage(BANNER_KEY) === '1';
    },
    dismissBanner: function () {
      writeStorage(BANNER_KEY, '1');
    },
    showNewBadge: showNewBadge
  };
});

/* Announcement banner state lives on $rootScope because the banner sits in index.html, above ui-view. */
angular.module('NamesModule').run([
  '$rootScope',
  'MediaLinksHelper',
  function ($rootScope, MediaLinksHelper) {
    var dismissed = MediaLinksHelper.isBannerDismissed();
    $rootScope.mediaGuideUrl = MediaLinksHelper.GUIDE_URL;
    $rootScope.mediaBannerVisible = function () {
      return !dismissed && !!$rootScope.logged_in_user && !($rootScope.$state && $rootScope.$state.is('login'));
    };
    $rootScope.dismissMediaBanner = function () {
      dismissed = true;
      MediaLinksHelper.dismissBanner();
    };
  }
]);

/* The banner wraps on narrow screens, so the header and menus are offset by its measured height (--media-banner-h). */
angular.module('NamesModule').directive('mediaBannerHeight', [
  '$window',
  '$timeout',
  function ($window, $timeout) {
    return {
      restrict: 'A',
      link: function (scope, element) {
        var root = $window.document.documentElement;
        var measure = function () {
          root.style.setProperty('--media-banner-h', element[0].offsetHeight + 'px');
        };
        measure();
        $timeout(measure, 0, false);
        angular.element($window).on('resize', measure);
        scope.$on('$destroy', function () {
          angular.element($window).off('resize', measure);
          root.style.setProperty('--media-banner-h', '0px');
        });
      }
    };
  }
]);
