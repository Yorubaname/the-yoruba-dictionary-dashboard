'use strict';

describe("Module: NamesModule: Controller: NamesAddEntriesCtrl", function () {

    var $scope;
    var namesService;

    beforeEach(function () {
        angular.mock.module('NamesModule');
        angular.mock.inject(function($rootScope, $controller, _NamesService_) {
            $scope = $rootScope.$new();
            namesService =_NamesService_;
            // Calls the success callback, as the service does after the API accepts the word.
            spyOn(namesService, 'addName').and.callFake(function (word, onSuccess) {
                onSuccess();
            });

            $controller('NamesAddEntriesCtrl', {
                $scope: $scope,
                NamesService: namesService
            });
            // The controller starts with an empty word; fill one in as the form would.
            $scope.word = { "testProp": "testVal" };
        });

    });

    it('Should call addName on NamesService and should reset the word that was filled in on submit', function() {
        $scope.submit();
        expect(namesService.addName).toHaveBeenCalledWith({ "testProp": "testVal" }, jasmine.any(Function));
        expect($scope.word).toEqual({});
    });

});