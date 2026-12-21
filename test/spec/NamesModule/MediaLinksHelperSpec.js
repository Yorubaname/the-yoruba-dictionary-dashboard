'use strict';

describe('Module: NamesModule: Factory: MediaLinksHelper', function () {
  var helper;
  var DAY = 24 * 60 * 60 * 1000;

  beforeEach(function () {
    angular.mock.module('NamesModule');
    angular.mock.inject(function (_MediaLinksHelper_) {
      helper = _MediaLinksHelper_;
    });
    window.localStorage.removeItem(helper.BANNER_KEY);
    window.localStorage.removeItem(helper.BADGE_KEY);
  });

  it('move swaps up and down and ignores moves past either end', function () {
    var list = ['a', 'b', 'c'];
    helper.move(list, 1, -1);
    expect(list).toEqual(['b', 'a', 'c']);
    helper.move(list, 1, 1);
    expect(list).toEqual(['b', 'c', 'a']);
    helper.move(list, 0, -1);
    helper.move(list, 2, 1);
    expect(list).toEqual(['b', 'c', 'a']);
  });

  it('banner stays until dismissed', function () {
    expect(helper.isBannerDismissed()).toBe(false);
    helper.dismissBanner();
    expect(helper.isBannerDismissed()).toBe(true);
    expect(window.localStorage.getItem('ydict77.mediaBannerDismissed')).toBe('1');
  });

  it('shows the NEW badge for 30 days from first sight', function () {
    var t0 = 1700000000000;
    expect(helper.showNewBadge(t0)).toBe(true);
    expect(window.localStorage.getItem('ydict77.mediaBadgeFirstSeen')).toBe(String(t0));
    expect(helper.showNewBadge(t0 + 29 * DAY)).toBe(true);
    expect(helper.showNewBadge(t0 + 30 * DAY)).toBe(false);
  });
});
