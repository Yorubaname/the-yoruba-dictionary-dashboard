"use strict";

describe("Module: NamesModule: Controller: namesEditEntryCtrl", function () {

    var $scope, $q, namesService, modal, choice, published, history, confirms, answer, visited;

    // Mimics $http's .success/.error on calls that finish at once.
    function done(ok) {
        var call = {
            success: function (fn) { if (ok) fn(); return call; },
            error: function (fn) { if (!ok) fn(); return call; }
        };
        return call;
    }

    function open(word, role) {
        angular.mock.inject(function ($rootScope, $controller, _$q_, $timeout) {
            $q = _$q_;
            $scope = $rootScope.$new();
            $scope.isAdmin = role === "admin";
            $scope.isLexicographer = role === "lex_pro";
            choice = $q.defer();
            published = true;
            history = [];
            confirms = 0;
            answer = true;
            visited = [];
            modal = null;
            namesService = {
                prevAndNextNames: angular.noop,
                getName: function (name, isDuplicate, fn) { fn(word); },
                updates: [],
                publishes: [],
                updateName: function (name, entry, fn) { this.updates.push(name); if (fn) fn(); },
                addNameToIndex: function (name) { this.publishes.push(name); return done(published); },
                removeNameFromIndex: function () { return done(true); }
            };
            $controller("namesEditEntryCtrl", {
                $scope: $scope,
                $stateParams: { entry: word.key },
                $state: { go: function (state, params) { visited.push(params.entry); } },
                NamesService: namesService,
                EtymologyService: { submitMissingDefinitions: function () { return $q.when(null); } },
                NamesEtymologyWorkflow: { formatSubmittedMeaningsMessage: angular.noop },
                toastr: { info: angular.noop, warning: angular.noop, error: angular.noop },
                $window: { confirm: function () { confirms++; return answer; }, history: { back: function () { history.push("back"); } } },
                MediaLinksHelper: { showNewBadge: angular.noop },
                $uibModal: { open: function (options) { modal = options; return { result: choice.promise }; } },
                ENV: { websiteUrl: "https://site.test" }
            });
            $timeout.flush();
        });
    }

    function word(state) {
        return { key: "\u1ecdj\u1ecd\u0301 \u00e0", word: "\u1ecdj\u1ecd\u0301 \u00e0", state: state, definitions: [{ content: "x" }], etymology: [] };
    }

    beforeEach(function () { angular.mock.module("NamesModule"); });

    it("saves a word that is not published without asking", function () {
        open(word("NEW"), "admin");
        $scope.submit();
        $scope.$digest();
        expect(modal).toBe(null);
        expect(namesService.updates.length).toBe(1);
        expect($scope.word.state).toBe("NEW");
    });

    it("saves nothing when the warning on a published word is cancelled", function () {
        open(word("PUBLISHED"), "admin");
        $scope.submit();
        choice.reject("cancel");
        $scope.$digest();
        expect(modal).not.toBe(null);
        expect(namesService.updates.length).toBe(0);
        expect($scope.word.state).toBe("PUBLISHED");
    });

    it("marks a published word as modified after Save only", function () {
        open(word("PUBLISHED"), "admin");
        $scope.submit();
        choice.resolve("save");
        $scope.$digest();
        expect(namesService.updates.length).toBe(1);
        expect(namesService.publishes.length).toBe(0);
        expect($scope.word.state).toBe("MODIFIED");
        expect($scope.statusClass).toBe("label-info");
    });

    it("saves then publishes after Save and publish", function () {
        open(word("PUBLISHED"), "lex_pro");
        $scope.submit();
        choice.resolve("publish");
        $scope.$digest();
        expect(namesService.updates.length).toBe(1);
        expect(namesService.publishes.length).toBe(1);
        expect($scope.word.state).toBe("PUBLISHED");
        expect(history.length).toBe(1);
    });

    it("shows the word as modified when it was saved but publishing failed", function () {
        open(word("PUBLISHED"), "admin");
        published = false;
        $scope.submit();
        choice.resolve("publish");
        $scope.$digest();
        expect($scope.word.state).toBe("MODIFIED");
        expect(history.length).toBe(0);
    });

    it("offers Save and publish only to people who can publish", function () {
        ["admin", "lex_pro", "lex_basic"].forEach(function (role) {
            open(word("PUBLISHED"), role);
            $scope.submit();
            expect(modal.resolve.canPublish()).toBe(role !== "lex_basic");
        });
    });

    it("moves to another word without saving or asking when nothing changed", function () {
        open(word("PUBLISHED"), "admin");
        $scope.goto("next");
        expect(namesService.updates.length).toBe(0);
        expect(confirms).toBe(0);
        expect(visited).toEqual(["next"]);
    });

    it("asks before leaving unsaved changes, and stays when told to", function () {
        open(word("PUBLISHED"), "admin");
        $scope.word.pronunciation = "x";
        answer = false;
        $scope.goto("next");
        expect(visited).toEqual([]);
        answer = true;
        $scope.goto("next");
        expect(confirms).toBe(2);
        expect(visited).toEqual(["next"]);
        expect(namesService.updates.length).toBe(0);
    });

    it("does not ask when the changes were just saved, but asks again after another change", function () {
        open(word("NEW"), "admin");
        $scope.word.pronunciation = "saved";
        $scope.submit();
        $scope.$digest();
        $scope.goto("next");
        expect(confirms).toBe(0);
        $scope.word.pronunciation = "x";
        $scope.goto("next");
        expect(confirms).toBe(1);
    });

    it("links to the saved title on the website, encoded", function () {
        open(word("PUBLISHED"), "admin");
        $scope.word.word = "changed";
        expect($scope.websiteUrl).toBe("https://site.test/entries/" + encodeURIComponent("\u1ecdj\u1ecd\u0301 \u00e0"));
    });
});
