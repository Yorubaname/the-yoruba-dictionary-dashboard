"use strict";

/* globals afterEach, KeyboardEvent */

describe("Module: CommonModule: busyOverlay", function () {

    var $http, $httpBackend, busyOverlay;

    beforeEach(function () {
        jasmine.clock().install();
        angular.mock.module("CommonModule");
        angular.mock.inject(function (_$http_, _$httpBackend_, _busyOverlay_) {
            $http = _$http_;
            $httpBackend = _$httpBackend_;
            busyOverlay = _busyOverlay_;
        });
    });

    afterEach(function () {
        jasmine.clock().tick(60001);
        jasmine.clock().uninstall();
    });

    function answer(status, config) {
        $httpBackend.expectGET("/v1/words/x").respond(status, {});
        $http.get("/v1/words/x", config).catch(angular.noop);
    }

    [200, 500].forEach(function (status) {
        it("blocks until the API answers with " + status, function () {
            answer(status);
            $httpBackend.flush();
            expect(busyOverlay.isBlocked()).toBe(true);
            jasmine.clock().tick(101);
            expect(busyOverlay.isBlocked()).toBe(false);
        });
    });

    it("does not block for a background request", function () {
        answer(200, { background: true });
        $httpBackend.flush();
        expect(busyOverlay.isBlocked()).toBe(false);
    });

    it("stays blocked until every request is done", function () {
        var first = busyOverlay.block();
        var second = busyOverlay.block();
        first();
        first();
        jasmine.clock().tick(101);
        expect(busyOverlay.isBlocked()).toBe(true);
        second();
        jasmine.clock().tick(101);
        expect(busyOverlay.isBlocked()).toBe(false);
    });

    it("gives the page back when the server never answers", function () {
        busyOverlay.block();
        jasmine.clock().tick(59000);
        expect(busyOverlay.isBlocked()).toBe(true);
        jasmine.clock().tick(1001);
        expect(busyOverlay.isBlocked()).toBe(false);
    });

    it("blocks typing but not reloading the page", function () {
        function press(options) {
            var event = new KeyboardEvent("keydown", angular.extend({ bubbles: true, cancelable: true }, options));
            document.body.dispatchEvent(event);
            return event.defaultPrevented;
        }
        expect(press({ key: "a" })).toBe(false);
        busyOverlay.block();
        expect(press({ key: "a" })).toBe(true);
        expect(press({ key: "v", ctrlKey: true })).toBe(true);
        expect(press({ key: "r", ctrlKey: true })).toBe(false);
        expect(press({ key: "F5" })).toBe(false);
    });
});
