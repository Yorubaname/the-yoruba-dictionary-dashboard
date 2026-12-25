"use strict";

/* Names API Endpoint Service, Extension for API requests for Name Entries resources only. Adapted from code base */
angular.module("NamesModule").service("NamesService", [
  "baseService",
  "toastr",
  "$state",
  "$localStorage",
  "$timeout",
  "_",
  function (api, toastr, $state, $localStorage, $timeout, _) {
    var cacheNames = function () {
      return api.get("/v1/words?all=true", null, null, { background: true }).success(function (resp) {
        $localStorage.entries = resp;
      });
    };

    // TODO turn to a component
    var isEmptyObj = function (obj) {
      // null and undefined are "empty"
      if (obj === null) {
        return true;
      }
      // Assume if it has a length property with a non-zero value
      // that that property is correct.
      if (obj.length > 0) {
        return false;
      }
      if (obj.length === 0) {
        return true;
      }
      // Otherwise, does it have any properties of its own?
      // Note that this doesn't handle
      // toString and valueOf enumeration bugs in IE < 9
      for (var key in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, key)) {
          return false;
        }
      }
      return true;
    };

    /**
     * Adds a name to the database;
     * @param nameEntry
     */
    this.addName = function (word, fn) {
      // include logged in user's details, only if none exist - applies to accepting suggested names
      if (!word.submittedBy) word.submittedBy = $localStorage.username;
      return api
        .postJson("/v1/words", word)
        .success(function () {
          toastr.success(
            word.word + " was successfully added. Add another name"
          );
          fn();
          cacheNames();
        })
        .error(function (error) {
          toastr.error(word.word + " could not be added: " + error.message);
        });
    };
    var getPrevAndNextNames = function (word, fn) {
      var index = _.findIndex($localStorage.entries, { word: word }),
        prev = $localStorage.entries[index - 1],
        next = $localStorage.entries[index + 1];
      return fn(prev, next);
    };
    this.prevAndNextNames = function (word, fn) {
      if ($localStorage.entries && $localStorage.entries.length)
        return getPrevAndNextNames(word, fn);
      else {
        return api.get("/v1/words", null, null, { background: true }).success(function (resp) {
          $localStorage.entries = resp;
          return getPrevAndNextNames(word, fn);
        });
      }
    };
    var namesLoadRequest;
    var requestAllNames = function () {
      if (!namesLoadRequest) {
        var request = api.get("/v1/words", { all: true }, null, { background: true });
        namesLoadRequest = request;
        request.then(
          function (response) {
            $localStorage.entries = response.data;
            if (namesLoadRequest === request) namesLoadRequest = null;
          },
          function () {
            if (namesLoadRequest === request) namesLoadRequest = null;
          }
        );
      }
      return namesLoadRequest;
    };
    this.getCachedNames = function (fn) {
      if ($localStorage.entries && $localStorage.entries.length)
        return fn($localStorage.entries);
      return this.refreshNames(fn);
    };
    this.refreshNames = function (fn) {
      return requestAllNames().then(function (response) {
        $localStorage.entries = response.data;
        if (fn) return fn($localStorage.entries);
        return $localStorage.entries;
      });
    };
    this.getAllNames = function () {
      return api.get("/v1/words", { all: true });
    };
    /**
     * Updates an existing name in the database;
     * @param nameEntry
     */
    this.updateName = function (originalName, wordEntry, fn) {
      wordEntry = angular.copy(wordEntry);
      return api
        .putJson("/v1/words/" + originalName, wordEntry)
        .success(function (resp) {
          toastr.success(wordEntry.word + " was successfully updated.");
          cacheNames();
          if (fn) return fn(resp);
        })
        .error(function () {
          toastr.error(
            wordEntry.word + " could not be updated. Please try again."
          );
        });
    };
    /**
     * Deletes a name from the database;
     * @param nameEntry
     */
    this.deleteName = function (entry, fn, status) {
      if (status === "suggested")
        return api
          .delete("/v1/words/suggestions/" + entry.id)
          .success(function () {
            toastr.success(
              entry.word +
              " with id: " +
              entry.id +
              " has been deleted successfully"
            );
            return fn();
          })
          .error(function () {
            toastr.error(
              entry.word +
              " with id: " +
              entry.id +
              " could not be deleted. Please try again."
            );
          });
      return api
        .deleteJson("/v1/words/" + entry.word, entry)
        .success(function () {
          toastr.success(entry.word + " has been deleted successfully");
          cacheNames();
          fn();
        })
        .error(function () {
          toastr.error(entry.word + " could not be deleted. Please try again.");
        });
    };
    this.deleteNames = function (words, fn, status) {
      words = _.pluck(words, "word");
      if (status === "suggested")
        return api
          .deleteJson("/v1/words/suggestions/batch", words)
          .success(function () {
            toastr.success(words.length + " suggested words have been deleted");
            return fn();
          })
          .error(function () {
            toastr.error("Could not delete selected words. Please try again.");
          });
      return api
        .deleteJson("/v1/words/batch", words)
        .success(function () {
          toastr.success(
            words.length + " words have been deleted successfully"
          );
          cacheNames();
          return fn();
        })
        .error(function () {
          toastr.error("Could not delete selected words. Please try again.");
        });
    };
    this.acceptSuggestedName = function (entry, fn) {
      return api
        .postJson("/v1/words/suggestions/" + entry.id + "/accept")
        .success(function (resp) {
          toastr.success(entry.word + " has been accepted for review");
          cacheNames();
          if (fn) return fn(resp);
        })
        .error(function () {
          toastr.error(entry.word + " could not be accepted. Please try again.");
        });
    };
    /**
     * Get a name
     * returns the one or zero result
     */
    this.getName = function (name, duplicate, fn, options) {
      return api
        .get("/v1/words/" + name, { duplicates: duplicate }, null, options)
        .success(function (resp) {
          return fn(resp);
        });
    };
    // The states a word list shows. Unpublished Words holds words never published (NEW) and words taken
    // off the website (UNPUBLISHED); arrays go out as repeated state= parameters.
    var statesFor = function (status) {
      if (status === "published") return "PUBLISHED";
      if (status === "unpublished") return ["NEW", "UNPUBLISHED"];
      if (status === "modified") return "MODIFIED";
      return undefined;
    };
    this.getNames = function (filter) {
      filter = !isEmptyObj(filter) ? filter : {};
      filter.page = filter.page || 1;
      filter.count = filter.count || 50;
      filter.orderBy = filter.orderBy || "updatedAt";
      if (filter.status === "suggested")
        return api.get("/v1/words/suggestions", { page: filter.page, count: filter.count });
      var states = statesFor(filter.status);
      if (states) filter.state = states;
      return api.get("/v1/words", filter);
    };
    this.countNames = function (status, fn) {
      var endpoint = "/v1/words/meta";
      if (status === "published") endpoint = "/v1/words/search/meta";
      if (status === "suggested") endpoint = "/v1/words/suggestions/meta";
      return api.get(endpoint, { count: true }).success(function (resp) {
        if (status === "modified") return fn(resp.totalModifiedNames);
        else if (status === "published") return fn(resp.totalPublishedNames);
        else if (status === "unpublished") return fn(resp.totalNewWords + (resp.totalUnpublishedWords || 0));
        else if (status === "suggested") return fn(resp.totalSuggestedWords);
        else if (status === "all") return fn(resp.totalNames);
        else return fn(resp);
      });
    };
    this.countFilteredNames = function (filter, fn) {
      var states = statesFor(filter.status);
      if (states) filter.state = states;
      delete filter.status;
      return api.get("/v1/words/count", filter).success(function (response) {
        return fn(response.totalCount);
      });
    };
    /**
     * Soft-deletes a word (pro-lexicographers and admins): renames it to "<word>-Deleted" and hides it
     * from everyone but admins. Resolves with the new title.
     */
    this.softDeleteName = function (word, comment) {
      return api
        .postJson("/v1/words/" + encodeURIComponent(word) + "/soft-delete", { comment: comment })
        .then(function (resp) {
          return resp.data.title;
        });
    };
    /** Soft-deleted words for admins to review: { words, totalCount }. */
    this.getSoftDeletedNames = function (dismissed, page, count) {
      return api
        .get("/v1/words/soft-deleted", { dismissed: !!dismissed, page: page || 1, count: count || 50 })
        .then(function (resp) {
          return resp.data;
        });
    };
    /** Takes a soft-deleted word off the review list; it stays deleted. */
    this.dismissSoftDeletedName = function (word) {
      return api.postJson("/v1/words/" + encodeURIComponent(word) + "/dismiss");
    };
    /** Today's word ({ date, word, definition }); empty when there is none. */
    this.getWordOfTheDay = function (fn) {
      return api.get("/v1/words/word-of-the-day").success(fn);
    };
    this.getRecentlyIndexedNames = function (fn) {
      return api.get("/v1/words/search/activity?q=index").success(fn);
    };
    this.inspectMediaLink = function (link, type) {
      return api.postJson("/v1/words/media/inspect", { link: link, type: type || null }, { background: true });
    };
    this.addNameToIndex = function (name) {
      return api.postJson("/v1/words/search/indexes/" + name);
    };
    this.removeNameFromIndex = function (name) {
      return api.deleteJson("/v1/words/search/indexes/" + name);
    };
    this.addNamesToIndex = function (namesJsonArray) {
      var words = _.pluck(namesJsonArray, "word");
      return api.postJson("/v1/words/search/indexes/batch", words);
    };
    this.removeNamesFromIndex = function (namesJsonArray) {
      var words = _.pluck(namesJsonArray, "word");
      return api.deleteJson("/v1/words/search/indexes/batch", words);
    };
    this.getRecentFeedbacks = function (fn) {
      return api.get("/v1/words/feedback").success(fn);
    };
    this.getFeedback = function (word, fn) {
      return api
        .get("/v1/words/feedback/", {
          word: word,
          feedback: true
        })
        .success(function (resp) {
          return fn(resp);
        });
    };
    this.deleteFeedbacks = function (word, fn) {
      return api
        .deleteJson("/v1/words/feedback/?word=" + word)
        .success(function () {
          toastr.success('All Feedbacks on ' + word + ' were deleted successfully!');
          fn();
        })
        .error(function () {
          return toastr.error(
            "Feedbacks on " + word + " were not deleted. Please try again."
          );
        });
    };
    this.deleteFeedback = function (id, word, fn) {
      return api
        .deleteJson("/v1/words/feedback/" + word + "/" + id)
        .success(function () {
          toastr.success(`Feedback on ${word} deleted successfully!`);
          return fn();
        })
        .error(function () {
          return toastr.error("Feedback was not deleted. Please try again.");
        });
    };
    this.getDefinitionsNeedingReview = function (page, count) {
      return api.get("/v1/words/definitions/needs-review", {
        page: page,
        count: count
      });
    };
  }
]);
