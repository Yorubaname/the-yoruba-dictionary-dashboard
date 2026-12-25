'use strict';

describe('Module: NamesModule: Controller: NameCounterController', function () {
  var wordOfTheDay;

  function build() {
    var scope;
    var service = {
      countNames: function (status, fn) {
        fn(status === '' ? {totalWords: 9, newWordsToday: 3, newWordsThisWeek: 12} : 0);
      },
      getNames: function () { return {success: function () {}}; },
      getRecentlyIndexedNames: function () {},
      getRecentFeedbacks: function () {},
      getWordOfTheDay: function (fn) { fn(wordOfTheDay); }
    };
    angular.mock.module('NamesModule');
    angular.mock.inject(function ($rootScope, $controller) {
      scope = $rootScope.$new();
      $controller('NameCounterController', {$scope: scope, NamesService: service});
    });
    return scope;
  }

  it('shows how many words are new today and this week', function () {
    var scope = build();
    expect(scope.count_new_today).toBe(3);
    expect(scope.count_new_this_week).toBe(12);
  });

  it('shows the word of the day', function () {
    wordOfTheDay = {date: '2026-12-25', word: 'alágbádá', definition: {content: 'x'}};
    expect(build().wordOfTheDay.word).toBe('alágbádá');
  });

  it('hides the word of the day when the API has none', function () {
    wordOfTheDay = '';
    expect(build().wordOfTheDay).toBe(null);
  });
});
