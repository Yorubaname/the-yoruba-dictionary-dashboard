"use strict";

describe("Module: CommonModule: unsavedChanges", function () {

    var $rootScope, scope, unsavedChanges, confirms, answer, listeners, session;

    beforeEach(function () {
        confirms = 0;
        answer = true;
        listeners = {};
        session = { isAuthenticated: true };
        angular.mock.module("CommonModule");
        angular.mock.module(function ($provide) {
            $provide.value("$localStorage", session);
            $provide.decorator("$window", function () {
                return {
                    document: document,
                    confirm: function () { confirms++; return answer; },
                    addEventListener: function (name, fn) { listeners[name] = fn; }
                };
            });
        });
        angular.mock.inject(function (_$rootScope_, _unsavedChanges_) {
            $rootScope = _$rootScope_;
            unsavedChanges = _unsavedChanges_;
        });
        scope = $rootScope.$new();
        scope.word = { word: "a", state: "PUBLISHED", pronunciation: null };
        unsavedChanges.track(scope, function () { return scope.word; });
        unsavedChanges.reset();
        scope.word.definitions = [{}]; // a directive fills in a missing field after loading
        document.body.click();
    });

    function closeTab() {
        var event = { preventDefault: function () { event.stopped = true; } };
        listeners.beforeunload(event);
        return !!event.stopped;
    }

    function movePage() {
        return !$rootScope.$broadcast("$stateChangeStart", {}).defaultPrevented;
    }

    it("lets an untouched, emptied or only published form go without asking", function () {
        scope.word.pronunciation = "";
        scope.word.state = "MODIFIED";
        expect(closeTab()).toBe(false);
        expect(movePage()).toBe(true);
        expect(confirms).toBe(0);
    });

    it("asks on closing the tab and on moving to another page", function () {
        scope.word.word = "b";
        expect(closeTab()).toBe(true);
        answer = false;
        expect(movePage()).toBe(false);
        answer = true;
        expect(movePage()).toBe(true);
        expect(confirms).toBe(2);
    });

    it("stops asking once saved, or once the form is gone", function () {
        scope.word.word = "b";
        unsavedChanges.markSaved();
        expect(closeTab()).toBe(false);
        scope.word.word = "c";
        expect(closeTab()).toBe(true);
        scope.$destroy();
        expect(closeTab()).toBe(false);
    });

    it("does not count changes the page makes itself, but keeps the editor's", function () {
        unsavedChanges.quietly(function () { scope.word.style = "x"; });
        expect(unsavedChanges.isDirty()).toBe(false);
        scope.word.word = "b";
        unsavedChanges.quietly(function () { scope.word.style = "y"; });
        expect(unsavedChanges.isDirty()).toBe(true);
    });

    it("does not hold up the login page after the session has ended", function () {
        scope.word.word = "b";
        session.isAuthenticated = undefined;
        expect(movePage()).toBe(true);
        expect(confirms).toBe(0);
    });
});
