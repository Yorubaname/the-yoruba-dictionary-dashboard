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

  var previewable = function (link, type) {
    return {
      link: link,
      type: type,
      $$inspection: { render: { kind: 'Iframe', url: 'https://example.test/embed' } }
    };
  };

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

  it('requires confirmation for a new previewable link', function () {
    var item = previewable('https://youtu.be/abc', 'YOUTUBE');
    expect(helper.needsConfirmation(item)).toBe(true);
    expect(helper.isConfirmed(item)).toBe(false);
    item.$$confirmed = true;
    expect(helper.isConfirmed(item)).toBe(true);
  });

  it('does not require confirmation for untouched links after a move', function () {
    var list = [previewable('https://youtu.be/a', 'YOUTUBE'), previewable('https://youtu.be/b', 'YOUTUBE')];
    helper.markSaved(list);
    helper.move(list, 0, 1);
    expect(helper.needsConfirmation(list[0])).toBe(false);
    expect(helper.needsConfirmation(list[1])).toBe(false);
  });

  it('requires confirmation again when a saved link changes', function () {
    var list = [previewable('https://youtu.be/a', 'YOUTUBE')];
    helper.markSaved(list);
    list[0].link = 'https://youtu.be/other';
    expect(helper.needsConfirmation(list[0])).toBe(true);
    list[0].link = 'https://youtu.be/a';
    list[0].type = 'LINK';
    expect(helper.needsConfirmation(list[0])).toBe(true);
  });

  it('does not require confirmation for Other link', function () {
    var item = { link: 'https://example.com', type: 'LINK', $$inspection: { render: { kind: 'Link', url: 'https://example.com' } } };
    expect(helper.needsConfirmation(item)).toBe(false);
    expect(helper.isConfirmed(item)).toBe(true);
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
