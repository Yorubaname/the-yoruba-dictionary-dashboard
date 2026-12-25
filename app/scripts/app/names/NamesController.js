/* globals confirm */

"use strict";

var GLOSSARY_REGENERATE_PROMPT = "Do you want to automatically generate gloss from this morphology value?" +
  "\nSelect Cancel/No to leave as is.";
var GLOSSARY_FETCH_SUCCESS = "Gloss generated from morphology. Please review and adjust as needed.";
var GLOSSARY_FETCH_ERROR = "Could not generate gloss from morphology.";
var GLOSSARY_RECHECK_WARNING = "Please, re-check gloss before saving/publishing as some parts might have been removed/changed.";
var PUBLISH_REVIEW_WARNING_PREFIX = "The following reviewed definitions will become publicly visible after publish:";
var PUBLISH_REVIEW_WARNING_SUFFIX = "\n\nContinue publishing?";

function notifySubmittedMeanings(toastr, namesEtymologyWorkflow, submissionResult) {
  var message = namesEtymologyWorkflow.formatSubmittedMeaningsMessage(submissionResult);
  if (message) {
    toastr.info(message, null, {
      timeOut: 0,
      extendedTimeOut: 0,
      closeButton: true,
      tapToDismiss: false
    });
  }
}

function submitMissingDefinitionsWithNotify(scope, etymologyService, namesEtymologyWorkflow, toastr) {
  return etymologyService.submitMissingDefinitions(scope.word.etymology)
    .then(function (submissionResult) {
      notifySubmittedMeanings(toastr, namesEtymologyWorkflow, submissionResult);
      return submissionResult;
    });
}

function generateGlossary(scope, etymologyService, namesEtymologyWorkflow, toastr) {
  var regenerate = confirm(GLOSSARY_REGENERATE_PROMPT);

  if (!regenerate) {
    return;
  }

  if (!scope.word.morphology) {
    scope.word.etymology = [];
    return;
  }

  namesEtymologyWorkflow.prepareGlossary(scope.word.morphology, etymologyService)
    .then(function (result) {
      scope.word.morphology = result.normalizedMorphology;
      scope.word.etymology = result.etymology;
      toastr.success(GLOSSARY_FETCH_SUCCESS);
    })
    .catch(function (error) {
      toastr.error(GLOSSARY_FETCH_ERROR);
      console.error(GLOSSARY_FETCH_ERROR + ":", error);
    });

  toastr.warning(GLOSSARY_RECHECK_WARNING);
}

function definitionNeedsReview(definition) {
  return !!definition && (definition.needsReview === true || definition.NeedsReview === true);
}

function hasReviewableYorubaDefinition(definition) {
  if (!definition) {
    return false;
  }

  var content = (definition.content || "").trim();
  if (!content) {
    return false;
  }

  return !/^\{\{.*\}\}$/.test(content);
}

function getDefinitionsMarkedReviewed(word) {
  var definitions = word && Array.isArray(word.definitions) ? word.definitions : [];
  return definitions.filter(function (definition) {
    return definitionNeedsReview(definition) && hasReviewableYorubaDefinition(definition) && definition.reviewed === true;
  });
}

function getUnreviewedRequiredDefinitions(word) {
  var definitions = word && Array.isArray(word.definitions) ? word.definitions : [];
  return definitions.filter(function (definition) {
    return definitionNeedsReview(definition) && (!hasReviewableYorubaDefinition(definition) || definition.reviewed !== true);
  });
}

function finalizeReviewedDefinitions(word) {
  var definitions = word && Array.isArray(word.definitions) ? word.definitions : [];
  definitions.forEach(function (definition) {
    if (definitionNeedsReview(definition) && hasReviewableYorubaDefinition(definition) && definition.reviewed === true) {
      definition.needsReview = false;
      definition.NeedsReview = false;
    }
  });
}

function buildPublishReviewWarning(word) {
  var reviewedDefinitions = getDefinitionsMarkedReviewed(word);
  if (reviewedDefinitions.length === 0) {
    return "";
  }

  var lines = reviewedDefinitions.map(function (definition, index) {
    var yoruba = (definition.content || "(No Yoruba definition)").trim();
    var english = (definition.englishTranslation || "(No English translation)").trim();
    return index + 1 + ". Yoruba: \"" + yoruba + "\" | English: \"" + english + "\"";
  });

  return PUBLISH_REVIEW_WARNING_PREFIX + "\n\n" + lines.join("\n") + PUBLISH_REVIEW_WARNING_SUFFIX;
}

/* Controllers */
angular
  .module("NamesModule")
  .controller("NamesAddEntriesCtrl", [
    "$rootScope",
    "$scope",
    "NamesService",
    "EtymologyService",
    "NamesEtymologyWorkflow",
    "toastr",
    "$timeout",
    "MediaLinksHelper",
    function ($rootScope, $scope, namesService, etymologyService, namesEtymologyWorkflow, toastr, $timeout, mediaLinksHelper) {
      $scope.new = true;
      $scope.showMediaNewBadge = mediaLinksHelper.showNewBadge();
      $scope.word = {};

      var duplicateLookupTimeout = null;
      var duplicateLookupId = 0;
      var duplicateWarningToast = null;

      $scope.check_duplicate = function (wordControl) {
        var candidate = ($scope.word.word || '').trim();
        if (!wordControl) return;

        duplicateLookupId++;
        var lookupId = duplicateLookupId;
        if (duplicateLookupTimeout) $timeout.cancel(duplicateLookupTimeout);
        if (duplicateWarningToast) {
          toastr.clear(duplicateWarningToast);
          duplicateWarningToast = null;
        }

        wordControl.$setValidity('alreadyExists', true);
        wordControl.$setValidity('duplicateCheck', !candidate);
        if (!candidate) return;

        duplicateLookupTimeout = $timeout(function () {
          namesService.getName(candidate, false, function (existing) {
            if (lookupId !== duplicateLookupId || candidate.toLocaleLowerCase() !== ($scope.word.word || '').trim().toLocaleLowerCase()) return;
            wordControl.$setValidity('duplicateCheck', true);
            if ((existing.word || '').toLocaleLowerCase() !== candidate.toLocaleLowerCase()) return;

            wordControl.$setValidity('alreadyExists', false);
            duplicateWarningToast = toastr.error('Word already exists. <a class="toast-edit-link" href="#/words/edit/' + encodeURIComponent(existing.key || existing.word) + '">Edit this word</a>', '', {
              allowHtml: true, timeOut: 0, extendedTimeOut: 0, closeButton: true, tapToDismiss: false
            });
          }, { background: true }).error(function (response, status) {
            if (lookupId !== duplicateLookupId || candidate.toLocaleLowerCase() !== ($scope.word.word || '').trim().toLocaleLowerCase()) return;
            wordControl.$setValidity('duplicateCheck', true);
            if (status === 404) wordControl.$setValidity('alreadyExists', true);
          });
        }, 300);
      };

      $scope.$on('$destroy', function () {
        if (duplicateLookupTimeout) $timeout.cancel(duplicateLookupTimeout);
        if (duplicateWarningToast) toastr.clear(duplicateWarningToast);
      });
      $scope.remove_self_morphology = function () {
        var word = ($scope.word.word || '').trim().toLocaleLowerCase();
        if (!word || !$scope.word.morphology) return;
        var parts = $scope.word.morphology.split('-');
        var filtered = parts.filter(function (part) { return part.trim().toLocaleLowerCase() !== word; });
        if (filtered.length !== parts.length) {
          $scope.word.morphology = filtered.join('-');
          toastr.warning('A word cannot contain a morphology part that points back to itself. The self-reference was removed.');
        }
      };
      $scope.submit = function () {
        $scope.remove_self_morphology();
        if (!Array.isArray($scope.word.etymology) || $scope.word.etymology.length === 0) {
          return namesService.addName($scope.word, function () {
            // reset the form models fields
            $scope.word = {};
          });
        }

        return submitMissingDefinitionsWithNotify($scope, etymologyService, namesEtymologyWorkflow, toastr)
          .then(function () {
            return namesService.addName($scope.word, function () {
              // reset the form models fields
              $scope.word = {};
            });
          });
      };

      $scope.publish = function () {
        console.log(
          "Each new word must go through review before getting published."
        );
      };

      $scope.generate_glossary = function () {
        $scope.remove_self_morphology();
        generateGlossary($scope, etymologyService, namesEtymologyWorkflow, toastr);
      };
    }
  ])
  .controller("namesEditEntryCtrl", [
    "$scope",
    "$stateParams",
    "$state",
    "NamesService",
    "EtymologyService",
    "NamesEtymologyWorkflow",
    "toastr",
    "$window",
    "MediaLinksHelper",
    "$uibModal",
    "ENV",
    "$timeout",
    function ($scope, $stateParams, $state, namesService, etymologyService, namesEtymologyWorkflow, toastr, $window, mediaLinksHelper, $uibModal, ENV, $timeout) {
      var originalName = null;

      var setState = function (state) {
        $scope.word.state = state;
        $scope.statusClass = state === 'PUBLISHED' ? 'label-success' :
          state === 'NEW' ? 'label-warning' :
          state === 'MODIFIED' ? 'label-info' :
          state === 'UNPUBLISHED' ? 'label-danger' :
          state === 'DELETED' ? 'label-inverse' : 'label-default';
      };

      // The word as loaded or last saved. The form's $dirty can't tell: the form's directives set it on load.
      var savedWord = null;
      var hasUnsavedChanges = function () {
        return savedWord !== null && angular.toJson($scope.word) !== savedWord;
      };

      // The API takes a published word off the website when an edit is saved; other states don't change.
      var markSaved = function () {
        if ($scope.word.state === 'PUBLISHED') setState('MODIFIED');
        savedWord = angular.toJson($scope.word);
      };

      $scope.showMediaNewBadge = mediaLinksHelper.showNewBadge();
      namesService.prevAndNextNames($stateParams.entry, function (prev, next) {
        $scope.prev = prev;
        $scope.next = next;
      });
      namesService.getName($stateParams.entry, false, function (resp) {
        $scope.word = resp;
        setState(resp.state);
        originalName = resp.key;
        // Uses the saved title, not the form field, which may hold an unsaved change.
        $scope.websiteUrl = ENV.websiteUrl ? ENV.websiteUrl + "/entries/" + encodeURIComponent(originalName) : null;

        // A word must have at least one definition
        if (!resp.definitions.length) {
          $scope.word.definitions.push({
            content: "",
            englishTranslation: "",
            examples: [],
            partOfSpeech: "",
            grammaticalFeature: null
          });
        }

        // Wait for the form's directives to fill in missing fields, so those don't count as changes.
        $timeout(function () {
          savedWord = angular.toJson($scope.word);
        });
      });

      $scope.remove_self_morphology = function () {
        var word = ($scope.word.word || '').trim().toLocaleLowerCase();
        if (!word || !$scope.word.morphology) return;
        var parts = $scope.word.morphology.split('-');
        var filtered = parts.filter(function (part) { return part.trim().toLocaleLowerCase() !== word; });
        if (filtered.length !== parts.length) {
          $scope.word.morphology = filtered.join('-');
          toastr.warning('A word cannot contain a morphology part that points back to itself. The self-reference was removed.');
        }
      };
      $scope.generate_glossary = function () {
        $scope.remove_self_morphology();
        generateGlossary($scope, etymologyService, namesEtymologyWorkflow, toastr);
      };

      $scope.has_unreviewed_required_definitions = function () {
        return getUnreviewedRequiredDefinitions($scope.word).length > 0;
      };

      $scope.publish = function () {
        if ($scope.has_unreviewed_required_definitions()) {
          toastr.warning("Please review all definitions needing review before publishing.");
          return;
        }

        var publishReviewWarning = buildPublishReviewWarning($scope.word);
        if (publishReviewWarning && !$window.confirm(publishReviewWarning)) {
          return;
        }

        finalizeReviewedDefinitions($scope.word);

        // update word first, then publish
        return submitMissingDefinitionsWithNotify($scope, etymologyService, namesEtymologyWorkflow, toastr)
          .then(function () {
            return namesService.updateName(originalName, $scope.word, function () {
              markSaved();
              // Publish the word
              return namesService
                .addNameToIndex(originalName)
                .success(function () {
                  setState("PUBLISHED");
                  $scope.word.indexed = true;
                  toastr.info($scope.word.word + " has been published");
                  return $window.history.back();
                })
                .error(function () {
                  toastr.error($scope.word.word + " was saved but could not be published. Please try Publish again.");
                });
            });
          });
      };

      $scope.goto = function (entry) {
        if (hasUnsavedChanges() && !$window.confirm("Your changes to " + originalName + " are not saved. Leave without saving them?")) return;
        return $state.go("auth.words.edit_entries", { entry: entry });
      };

      var save = function () {
        finalizeReviewedDefinitions($scope.word);

        return submitMissingDefinitionsWithNotify($scope, etymologyService, namesEtymologyWorkflow, toastr)
          .then(function () {
            return namesService.updateName(originalName, $scope.word, markSaved);
          });
      };

      $scope.submit = function () {
        $scope.remove_self_morphology();
        if ($scope.has_unreviewed_required_definitions()) {
          toastr.warning("Please review all definitions needing review before saving.");
          return;
        }

        if ($scope.word.state !== "PUBLISHED") return save();

        // Saving takes a published word off the website, so ask first.
        return $uibModal
          .open({
            templateUrl: "tmpls/words/partials/savePublishedModal.html",
            controller: "namesSavePublishedModalCtrl",
            resolve: {
              word: function () { return originalName; },
              canPublish: function () { return !!($scope.isAdmin || $scope.isLexicographer); }
            }
          })
          .result.then(function (choice) {
            return choice === "publish" ? $scope.publish() : save();
          }, angular.noop); // Cancel or closing the window: nothing is saved
      };

      $scope.delete = function () {
        if (
          $window.confirm(
            "Are you sure you want to delete " + $scope.word.word + "?"
          )
        ) {
          return namesService.deleteName($scope.word, function () {
            return $window.history.back();
          });
        }
      };

      // Takes a published word off the website and back to the Unpublished Words list.
      $scope.unpublish = function () {
        if (!$window.confirm("Unpublish " + originalName + "? It will be taken off the website.")) return;
        return namesService
          .removeNameFromIndex(originalName)
          .success(function () {
            setState("UNPUBLISHED");
            toastr.info(originalName + " has been unpublished");
          })
          .error(function () {
            toastr.error(originalName + " could not be unpublished. Please try again.");
          });
      };

      // Asks why, then renames the word to "<word>-Deleted" and hides it from everyone but admins.
      $scope.softDelete = function () {
        return $uibModal
          .open({
            templateUrl: "tmpls/words/partials/softDeleteModal.html",
            controller: "namesSoftDeleteModalCtrl",
            resolve: { word: function () { return originalName; } }
          })
          .result.then(function () {
            toastr.success(originalName + " has been removed and sent to an admin for review.");
            return $window.history.back();
          });
      };
    }
  ])
  .controller("namesSavePublishedModalCtrl", [
    "$scope",
    "$uibModalInstance",
    "word",
    "canPublish",
    function ($scope, $uibModalInstance, word, canPublish) {
      $scope.word = word;
      $scope.canPublish = canPublish;

      $scope.choose = function (choice) {
        $uibModalInstance.close(choice);
      };

      $scope.cancel = function () {
        $uibModalInstance.dismiss("cancel");
      };
    }
  ])
  .controller("namesSoftDeleteModalCtrl", [
    "$scope",
    "$uibModalInstance",
    "NamesService",
    "toastr",
    "word",
    function ($scope, $uibModalInstance, namesService, toastr, word) {
      $scope.word = word;
      $scope.form = { comment: "" };
      $scope.saving = false;

      $scope.hasComment = function () {
        return !!($scope.form.comment || "").trim();
      };

      $scope.softDelete = function () {
        if (!$scope.hasComment()) return;
        $scope.saving = true;
        return namesService
          .softDeleteName(word, $scope.form.comment.trim())
          .then(function (newTitle) {
            $uibModalInstance.close(newTitle);
          })
          .catch(function (error) {
            $scope.saving = false;
            var message = error && error.data && (error.data.message || error.data.title);
            toastr.error(message || word + " could not be soft-deleted. Please try again.");
          });
      };

      $scope.cancel = function () {
        $uibModalInstance.dismiss("cancel");
      };
    }
  ])
  .controller("namesListEntriesCtrl", [
    "$scope",
    "NamesService",
    "$stateParams",
    "$window",
    "toastr",
    "$q",
    function ($scope, namesService, $stateParams, $window, toastr, $q) {
      $scope.wordsList = [];
      $scope.status = $stateParams.status;
      $scope.orderBy = "updatedAt";
      $scope.listFilters = {
        submittedBy: "",
        lastUpdatedBy: ""
      };
      // Page state lives on an object so the "Show N words" select (inside an ng-if child scope)
      // and the pager write to the same values the controller reads.
      // Page sizes stay within the API's Words:MaxListCount (300).
      $scope.pageSizes = [10, 20, 50, 100, 250];
      $scope.pagination = { current: 1, itemsPerPage: 50 };
      $scope.sort = function (keyname) {
        if ($scope.sortKey === keyname) {
          $scope.reverse = !$scope.reverse;
        } else {
          $scope.reverse = true;
        }
        $scope.sortKey = keyname;
      };
      var latestModifier = function (entry) {
        var modifiers = entry && entry.modifiers || [];
        return modifiers.reduce(function (latest, modifier) {
          if (!modifier || !modifier.at) return latest;
          return !latest || new Date(modifier.at) > new Date(latest.at) ? modifier : latest;
        }, null);
      };
      $scope.lastEditedBy = function (entry) {
        var modifier = latestModifier(entry);
        return modifier && modifier.by || entry && entry.updatedBy || "";
      };
      $scope.lastEditedAt = function (entry) {
        var modifier = latestModifier(entry);
        return modifier && modifier.at || entry && entry.updatedAt;
      };
      $scope.sortByDate = function (orderBy) {
        $scope.sortKey = null;
        $scope.reverse = false;
        $scope.orderBy = orderBy;
        $scope.fetch(1);
      };
      $scope.refreshListCount = function (fn) {
        var done = function (count) {
          $scope.wordsListItems = count;
          if (fn) fn(count);
        };
        // /v1/words/meta reports totalPublishedWords etc., which countNames doesn't read for
        // these lists; /v1/words/count takes the same state filter as the list itself.
        if ($stateParams.status === "suggested")
          return namesService.countNames($stateParams.status, done);
        var filters = { status: $stateParams.status };
        if ($scope.listFilters.submittedBy) filters.submittedBy = $scope.listFilters.submittedBy;
        if ($scope.listFilters.lastUpdatedBy) filters.lastUpdatedBy = $scope.listFilters.lastUpdatedBy;
        namesService.countFilteredNames(filters, done);
      };
      // After entries leave the list (accepted/deleted), recount and reload the current page,
      // stepping back a page if the current one no longer exists.
      var reloadCurrentPage = function () {
        $scope.refreshListCount(function (total) {
          var lastPage = Math.max(1, Math.ceil(total / $scope.pagination.itemsPerPage));
          $scope.fetch(Math.min($scope.pagination.current, lastPage));
        });
      };
      $scope.applyListFilters = function () {
        $scope.refreshListCount();
        $scope.fetch(1);
      };
      $scope.clearFilters = function () {
        $scope.search = "";
        $scope.listFilters.submittedBy = "";
        $scope.listFilters.lastUpdatedBy = "";
        $scope.refreshListCount();
        $scope.fetch(1);
      };
      // dir-paginate calls on-page-change whenever pagination.current changes, not only on clicks,
      // and again when the page size changes. So: set the page as the request goes out (never
      // from a response), drop a request identical to one still in flight, and render only the
      // latest request's response so a slow earlier page can't overwrite the one asked for last.
      // A page-size change reaches fetch through dir-paginate's own watcher with the old page
      // number, so a changed size always restarts at page 1.
      var latestRequestId = 0;
      var inFlightKey = null;
      var lastPageSize = $scope.pagination.itemsPerPage;
      $scope.fetch = function (newPageNumber) {
        var page = newPageNumber || 1;
        if ($scope.pagination.itemsPerPage !== lastPageSize) page = 1;
        lastPageSize = $scope.pagination.itemsPerPage;
        var filters = {
          status: $stateParams.status,
          page: page,
          count: $scope.pagination.itemsPerPage,
          orderBy: $scope.orderBy
        };
        if ($scope.listFilters.submittedBy) filters.submittedBy = $scope.listFilters.submittedBy;
        if ($scope.listFilters.lastUpdatedBy) filters.lastUpdatedBy = $scope.listFilters.lastUpdatedBy;
        var key = angular.toJson(filters);
        if (key === inFlightKey) return;
        inFlightKey = key;
        var requestId = ++latestRequestId;
        $scope.pagination.current = page;
        return namesService
          .getNames(filters)
          .success(function (responseData) {
            if (requestId !== latestRequestId) return;
            $scope.wordsList = responseData;
          })
          .finally(function () {
            if (requestId === latestRequestId) inFlightKey = null;
          });
      };
      $scope.refreshListCount();
      $scope.fetch();
      $scope.delete = function (entry) {
        if (
          entry &&
          $window.confirm("Are you sure you want to delete " + entry.word + "?")
        ) {
          return namesService.deleteName(
            entry,
            reloadCurrentPage,
            $scope.status
          );
        }
        var entries = $.map($scope.wordsList, function (elem) {
          if (elem.isSelected === true) return elem;
        });
        if (!entries.length) return toastr.warning("Select words to delete");
        if (
          !$window.confirm(
            "Are you sure you want to delete the selected words?"
          )
        )
          return;
        return namesService.deleteNames(entries, reloadCurrentPage, $scope.status);
      };
      $scope.indexName = function (entry) {
        if (entry.state === "NEW")
          return namesService.addNameToIndex(entry.word).success(function () {
            entry.state = "PUBLISHED";
            entry.indexed = true;
          });
        else if (entry.state === "MODIFIED")
          return namesService.addNameToIndex(entry.word).success(function () {
            entry.state = "PUBLISHED";
            entry.indexed = true;
          });
        // assume entry is published and objective is to unpublish it
        else
          return namesService
            .removeNameFromIndex(entry.word)
            .success(function () {
              entry.indexed = false;
              entry.state = "NEW";
            });
      };
      $scope.republishNames = function () {
        var entries = $.map($scope.wordsList, function (elem) {
          if (elem.isSelected === true) return elem;
        });
        if (!entries.length)
          return toastr.warning("No words selected to republish");
        return namesService.removeNamesFromIndex(entries).success(function () {
          return namesService.addNamesToIndex(entries).success(function () {
            $.map(entries, function (entry) {
              entry.state = "PUBLISHED";
              entry.indexed = true;
            });
            toastr.success(entries.length + " words have been republished");
          });
        });
      };
      $scope.indexNames = function (action) {
        var entries = $.map($scope.wordsList, function (elem) {
          if (elem.isSelected === true) return elem;
        });
        if (entries.length > 0) {
          if (!action || action === "add") {
            namesService
              .addNamesToIndex(entries)
              .success(function () {
                $.map(entries, function (entry) {
                  entry.indexed = true;
                  entry.state = "PUBLISHED";
                });
                toastr.success(entries.length + " words have been published");
              })
              .error(function () {
                toastr.error("Selected words could not be published");
              });
          } else {
            namesService
              .removeNamesFromIndex(entries)
              .success(function () {
                $.map(entries, function (entry) {
                  entry.indexed = false;
                  entry.state = "NEW";
                });
                toastr.success(entries.length + " words unpublished");
              })
              .error(function () {
                return toastr.error("Selected words could not be unpublished");
              });
          }
        } else {
          toastr.warning("No words selected");
        }
      };
      /**
       * Adds the suggested name to the list of words eligible to be added to search index
       */
      var acceptSuggestedName = function (entry) {
        if (!entry || !entry.id) return $q.when();
        return namesService.acceptSuggestedName(entry, angular.noop);
      };
      // Accept Suggested Name/s, then reload the page once all requests settle
      $scope.accept = function (entry) {
        var entries = entry ? [entry] : $.map($scope.wordsList, function (elem) {
          if (elem.isSelected === true) return elem;
        });
        if (!entries.length) return toastr.warning("Please select words to accept.");
        var settled = entries.map(function (item) {
          return acceptSuggestedName(item).catch(angular.noop);
        });
        return $q.all(settled).then(reloadCurrentPage);
      };
    }
  ])
  .controller("namesByUserListCtrl", [
    "$scope",
    "NamesService",
    "$window",
    function ($scope, namesService, $window) {
      $scope.wordsList = [];
      namesService
        .getNames({ submittedBy: $scope.user.email })
        .success(function (responseData) {
          $scope.wordsListItems = responseData.length;
          $scope.wordsList = [];
          responseData.forEach(function (name) {
            $scope.wordsList.push(name);
          });
        });
      $scope.$on("onRepeatLast", function () {
        $("#user_list").listnav({
          filterSelector: ".ul_name",
          includeNums: false,
          removeDisabled: true,
          showCounts: false,
          onClick: function () {
            $scope.wordsListItems = $window.document.getElementsByClassName(
              "listNavShow"
            ).length;
            $scope.$apply();
          }
        });
      });
    }
  ])
  .controller("nameSearchCtrl", [
    "$controller",
    "$scope",
    "$stateParams",
    "$localStorage",
    function ($controller, $scope, $stateParams, $localStorage) {
      if ($stateParams.entry) {
        $scope.search = { entry: $stateParams.entry };
        $controller("SearchController", { $scope: $scope });
        $scope.results = $localStorage.searchResults;
      }
    }
  ])
  .controller("namesFeedbacksCtrl", [
    "$scope",
    "NamesService",
    "$window",
    "toastr",
    function ($scope, namesService, $window) {
      $scope.count = 50;
      $scope.feedbacks = [];
      $scope.pagination = { current: 1 };
      $scope.sort = function (keyname) {
        $scope.sortKey = keyname;
        //set the sortKey to the param passed
        $scope.reverse = !$scope.reverse; //if true make it false and vice versa
      };
      $scope.fetch = function (newPageNumber) {
        return namesService.getRecentFeedbacks(function (responseData) {
          $scope.pagination.current = newPageNumber || 1;
          $scope.feedbacks = [];
          responseData.forEach(function (n) {
            $scope.feedbacks.push(n);
          });
        });
      };
      $scope.fetch();
      $scope.delete = function (entry) {
        // delete listed feedback entry
        if (
          entry &&
          $window.confirm(
            "Are you sure you want to delete this feedback on " +
            entry.word +
            "?"
          )
        ) {
          return namesService.deleteFeedback(entry.id, function () {
            $scope.feedbacks.splice($scope.feedbacks.indexOf(entry), 1); // $scope.count--
          });
        }
      };
      // noop function as there's no option for mass feedback delete by ids
      $scope.deleteAll = function () { };
    }
  ])
  .controller("namesDefinitionsNeedingReviewCtrl", [
    "$scope",
    "NamesService",
    function ($scope, namesService) {
      $scope.wordsList = [];
      $scope.count = 50;
      $scope.pagination = { current: 1 };
      $scope.sort = function (keyname) {
        $scope.sortKey = keyname;
        $scope.reverse = !$scope.reverse;
      };
      $scope.fetch = function (newPageNumber, count) {
        var page = newPageNumber || 1;
        var pageSize = count || $scope.count;
        return namesService
          .getDefinitionsNeedingReview(page, pageSize)
          .success(function (responseData) {
            $scope.wordsList = responseData.items || [];
            $scope.pagination.current = responseData.page || page;
            $scope.wordsListItems = responseData.totalItems || 0;
          });
      };
      $scope.fetch();
    }
  ])
  // Admins review soft-deleted words: dismiss them (they stay deleted) or delete them permanently.
  .controller("namesSoftDeletedCtrl", [
    "$scope",
    "NamesService",
    "toastr",
    "$window",
    function ($scope, namesService, toastr, $window) {
      $scope.words = [];
      $scope.totalCount = 0;
      $scope.showDismissed = false;
      $scope.pagination = { current: 1, itemsPerPage: 50 };

      $scope.fetch = function (page) {
        page = page || 1;
        return namesService
          .getSoftDeletedNames($scope.showDismissed, page, $scope.pagination.itemsPerPage)
          .then(function (data) {
            $scope.words = data.words || [];
            $scope.totalCount = data.totalCount || 0;
            $scope.pagination.current = page;
          })
          .catch(function () {
            toastr.error("Could not load soft-deleted words. Please try again.");
          });
      };

      $scope.toggleDismissed = function () {
        return $scope.fetch(1);
      };

      $scope.dismiss = function (entry) {
        return namesService
          .dismissSoftDeletedName(entry.word)
          .success(function () {
            toastr.success(entry.word + " dismissed. It stays deleted.");
            return $scope.fetch($scope.pagination.current);
          })
          .error(function () {
            toastr.error(entry.word + " could not be dismissed. Please try again.");
          });
      };

      $scope.deletePermanently = function (entry) {
        if (!$window.confirm("Permanently delete " + entry.word + "? This cannot be undone.")) return;
        return namesService.deleteName(entry, function () {
          return $scope.fetch($scope.pagination.current);
        });
      };

      $scope.fetch(1);
    }
  ]);
