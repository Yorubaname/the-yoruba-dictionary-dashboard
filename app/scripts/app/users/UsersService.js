'use strict';

/* Users API Endpoint Service */
angular.module('UsersModule').service('usersService', [
  'baseService',
  '$state',
  'toastr',
  function (api, $state, toastr) {
    this.getUser = function (email) {
      return api.get('/v1/auth/users/' + email);
    };
    this.addUser = function (user) {
      return api.postJson('/v1/auth/create', user).success(function () {
        toastr.success('User account with email ' + user.email + ' successfully created.');
      }).error(function (resp) {
        console.log(resp);
        toastr.error('User account could not be created. Try again.');
      });
    };
    /* updated user information */
    this.updateUser = function (user) {
      return api.patchJson('/v1/auth/users/' + user.email, user).success(function (resp) {
        console.log(resp);
        toastr.success('User account with email ' + user.email + ' successfully updated.');
        $state.go('auth.users.list_users', {role: 'all'});
      }).error(function (resp) {
        console.log(resp);
        toastr.error('User account could not be updated. Try again.');
      });
    };
    this.countUsers = function (fn) {
      return api.get('/v1/auth/meta', { count: true }).success(function (resp) {
        return fn(resp.totalUsers);
      });
    };
    this.getUsers = function () {
      return api.get('/v1/auth/users');
    };
    this.getMeta = function () {
      return api.get('/v1/auth/meta');
    };
    this.disableUsers = function (emails) {
      return api.postJson('/v1/auth/users/disable', { emails: emails });
    };
    this.enableUsers = function (emails) {
      return api.postJson('/v1/auth/users/enable', { emails: emails });
    };
    this.deleteUser = function (user, fn) {
      return api.deleteJson('/v1/auth/users/' + user.email, user).success(function () {
        toastr.success('User account with email ' + user.email + ' has been deleted.');
        return fn();
      });
    };
  }
]);