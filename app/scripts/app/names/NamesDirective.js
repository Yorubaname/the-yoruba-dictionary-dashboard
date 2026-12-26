"use strict";

/* Directives */
angular
  .module("NamesModule") // Directive adds the geolocation autocompletes on the tagsInput field of Name Form
  .directive("nameForm", [
    "geolocationService",
    function (geo) {
      return {
        link: function (scope) {
          geo.load().then(function (data) {
            scope.geolocations = data;
          });

          scope.query = function (query) {
            if (!scope.geolocations) return [];

            if (!query || query.trim() === '') {
              // If the query is empty or null, return the full list
              return scope.geolocations;
            }

            // Otherwise, filter the list based on the query
            return scope.geolocations.filter(function (location) {
              return location.place.toLowerCase().indexOf(query.toLowerCase()) !== -1;
            });
          };
        }
      };
    }
  ]) // Directive adds array of Etymology fields to the Name Form
  .directive("etymology", [
    "$stateParams",
    "EtymologyService",
    "toastr",
    function ($stateParams, etymologyService, toastr) {
      return {
        replace: true,
        restrict: "E",
        templateUrl: "tmpls/words/directives/etymology.html",
        link: function (scope) {
          var hasWordModel = function () {
            return !!scope.word;
          };

          var ensureEtymologyArray = function () {
            if (!hasWordModel()) {
              return false;
            }

            if (!Array.isArray(scope.word.etymology)) {
              scope.word.etymology = [];
            }

            return true;
          };

          var normalizePart = function (part) {
            return (part || "").toLowerCase().normalize("NFC").trim();
          };

          var findDuplicateIndex = function (part, currentIndex) {
            if (!ensureEtymologyArray() || !part) {
              return -1;
            }

            for (var i = 0; i < scope.word.etymology.length; i++) {
              if (i === currentIndex) {
                continue;
              }

              if (normalizePart(scope.word.etymology[i] && scope.word.etymology[i].part) === part) {
                return i;
              }
            }

            return -1;
          };

          var ensureDefinitionState = function (item) {
            if (!Array.isArray(item.definitions)) {
              item.definitions = [];
            }

            if (typeof item.selectedDefinitionIndex !== "number") {
              item.selectedDefinitionIndex = item.definitions.indexOf(item.meaning);
            }

            if (item.selectedDefinitionIndex < 0 || item.selectedDefinitionIndex >= item.definitions.length) {
              item.selectedDefinitionIndex = -1;
            }
          };

          var applyFetchedDefinitions = function (item, definitions) {
            var normalizedDefinitions = Array.isArray(definitions) ? definitions : [];
            item.definitions = normalizedDefinitions;
            item.selectedDefinitionIndex = normalizedDefinitions.length > 0 ? 0 : -1;

            if (normalizedDefinitions.length > 0) {
              item.meaning = normalizedDefinitions[0];
            }
          };

          if (!$stateParams.entry) {
            scope.word.etymology = [];
          }

          scope.add_etymology = function () {
            if (!ensureEtymologyArray()) {
              return;
            }

            return scope.word.etymology.push({
              part: "",
              meaning: "",
              definitions: [],
              selectedDefinitionIndex: -1,
              isFresh: true
            });
          };

          scope.fetch_definitions = function (etymology) {
            if (!etymology || !etymology.isFresh) {
              return;
            }

            var currentIndex = ensureEtymologyArray() ? scope.word.etymology.indexOf(etymology) : -1;

            var normalizedPart = normalizePart(etymology.part);
            if (!normalizedPart) {
              etymology.definitions = [];
              etymology.selectedDefinitionIndex = -1;
              etymology.meaning = "";
              return;
            }

            if (findDuplicateIndex(normalizedPart, currentIndex) >= 0) {
              if (currentIndex >= 0) {
                scope.word.etymology.splice(currentIndex, 1);
              }
              toastr.warning("Duplicate etymology part \"" + normalizedPart + "\" was removed.");
              return;
            }

            etymology.part = normalizedPart;

            etymologyService.getMeanings([normalizedPart])
              .then(function (data) {
                var definitions = data && (data[normalizedPart] || data[etymology.part]) || [];
                applyFetchedDefinitions(etymology, definitions);
              })
              .catch(function () {
                toastr.error("Could not fetch English definitions for this etymology part.");
              });
          };

          scope.can_cycle = function (index) {
            var item = scope.word.etymology[index];
            if (!item) {
              return false;
            }

            ensureDefinitionState(item);
            return item.definitions.length > 1;
          };

          scope.cycle_meaning = function (index) {
            var item = scope.word.etymology[index];
            if (!item) {
              return;
            }

            ensureDefinitionState(item);
            if (item.definitions.length <= 1) {
              return;
            }

            item.selectedDefinitionIndex = (item.selectedDefinitionIndex + 1) % item.definitions.length;
            item.meaning = item.definitions[item.selectedDefinitionIndex];
          };

          scope.definition_position = function (index) {
            var item = scope.word.etymology[index];
            if (!item) {
              return 0;
            }

            ensureDefinitionState(item);
            return item.selectedDefinitionIndex >= 0 ? item.selectedDefinitionIndex + 1 : 0;
          };

          scope.definition_total = function (index) {
            var item = scope.word.etymology[index];
            if (!item) {
              return 0;
            }

            ensureDefinitionState(item);
            return item.definitions.length;
          };

          scope.remove_etymology = function (index) {
            if (!ensureEtymologyArray()) {
              return;
            }

            scope.word.etymology.splice(index, 1);
          };

          scope.$watch(
            "word.etymology",
            function () {
              if (!ensureEtymologyArray()) {
                return;
              }

              if (Array.isArray(scope.word.etymology)) {
                scope.word.etymology.forEach(ensureDefinitionState);
              }

              scope.form.$dirty = true;
            },
            true
          );
        }
      };
    }
  ]) // Directive adds array of definition fields to the word Form
  .directive("definition", [
    "$stateParams",
    function ($stateParams) {
      return {
        replace: true,
        restrict: "E",
        templateUrl: "tmpls/words/directives/definition.html",
        link: function (scope) {
          var ensureDefinitionsArray = function () {
            if (!scope.word) {
              return false;
            }

            if (!Array.isArray(scope.word.definitions)) {
              scope.word.definitions = [];
            }

            return true;
          };

          var definitionNeedsReview = function (definition) {
            return !!definition && (definition.needsReview === true || definition.NeedsReview === true);
          };

          var hasReviewableYorubaDefinition = function (definition) {
            if (!definition) {
              return false;
            }

            var content = (definition.content || "").trim();
            if (!content) {
              return false;
            }

            // Placeholder template values are treated as not-yet-populated content.
            return !/^\{\{.*\}\}$/.test(content);
          };

          var ensureReviewState = function (definition) {
            if (!definition) {
              return;
            }

            if (definitionNeedsReview(definition)) {
              if (!hasReviewableYorubaDefinition(definition)) {
                definition.reviewed = false;
              } else if (definition.reviewed !== true) {
                definition.reviewed = false;
              }
            } else {
              definition.reviewed = true;
            }
          };

          if (!$stateParams.entry) {
            scope.word.definitions = [
              {
                content: "",
                englishTranslation: "",
                examples: [],
                reviewed: true
              }
            ];
          }

          scope.is_review_required = function (definition) {
            return definitionNeedsReview(definition);
          };

          scope.can_mark_reviewed = function (definition) {
            return definitionNeedsReview(definition) && hasReviewableYorubaDefinition(definition);
          };

          scope.add_definition = function () {
            if (!ensureDefinitionsArray()) {
              return;
            }

            var previous = scope.word.definitions[scope.word.definitions.length - 1];

            return scope.word.definitions.push({
              content: "",
              englishTranslation: "",
              examples: [],
              partOfSpeech: previous && previous.partOfSpeech ? previous.partOfSpeech : "",
              grammaticalFeature: null,
              reviewed: true
            });
          };

          // Grammatical feature only applies to verbs.
          scope.on_pos_change = function (definition) {
            if (definition.partOfSpeech !== "Verb") {
              definition.grammaticalFeature = null;
            }
          };

          scope.remove_definition = function (index) {
            if (!ensureDefinitionsArray()) {
              return;
            }

            scope.word.definitions.splice(index, 1);
            if (scope.word.definitions.length < 1)
              return scope.word.definitions.push({
                content: "",
                englishTranslation: "",
                examples: [],
                partOfSpeech: "",
                grammaticalFeature: null,
                reviewed: true
              });
          };

          // Swaps the item at `index` with its neighbour: step -1 moves it up, +1 down. Out of range does nothing.
          var move = function (list, index, step) {
            var target = index + step;
            if (!Array.isArray(list) || index < 0 || index >= list.length || target < 0 || target >= list.length) {
              return;
            }
            var item = list[index];
            list[index] = list[target];
            list[target] = item;
          };

          scope.move_definition = function (index, step) {
            if (!ensureDefinitionsArray()) {
              return;
            }
            move(scope.word.definitions, index, step);
          };

          scope.move_example = function (definition, index, step) {
            move(definition.examples, index, step);
          };

          scope.add_example = function (definition) {
            definition.examples = definition.examples || [];
            return definition.examples.push({
              content: "",
              englishTranslation: "",
              type: ""
            });
          };

          scope.remove_example = function (definition, index) {
            definition.examples = definition.examples || [];
            return definition.examples.splice(index, 1);
          };

          scope.$watch(
            "word.definitions",
            function () {
              if (!ensureDefinitionsArray()) {
                return;
              }

              if (Array.isArray(scope.word.definitions)) {
                scope.word.definitions.forEach(ensureReviewState);
              }

              if (scope.form) {
                scope.form.$dirty = true;
              }
            },
            true
          );
        }
      };
    }
  ])
  .directive("multimedia", [
    "$stateParams",
    "$timeout",
    "$sce",
    "NamesService",
    "MediaLinksHelper",
    "ENV",
    "unsavedChanges",
    function ($stateParams, $timeout, $sce, namesService, helper, ENV, unsavedChanges) {
      return {
        replace: true,
        restrict: "E",
        templateUrl: "tmpls/words/directives/multimedia.html",
        link: function (scope) {
          if (!$stateParams.entry) {
            scope.word.mediaLinks = [];
          }

          scope.sources = helper.CHOOSABLE_SOURCES.map(function (value) {
            return { value: value, name: helper.DISPLAY_NAMES[value] };
          });
          scope.sourceName = function (type) {
            return helper.DISPLAY_NAMES[type] || type;
          };
          // One trusted value per URL. Since AngularJS 1.7, ng-src on <audio> and <video> watches the trusted object
          // itself, so a new object on every digest never settles and aborts the page ($rootScope:infdig).
          var trustedUrls = {};
          scope.trustUrl = function (url) {
            if (!url) return url;
            if (!Object.prototype.hasOwnProperty.call(trustedUrls, url)) {
              trustedUrls[url] = $sce.trustAsResourceUrl(url);
            }
            return trustedUrls[url];
          };
          // YDICT-114: the API stores the thumbnail the entry page shows when it inspects the link.
          scope.thumbnailUrl = function (link) {
            var id = link && link.$$inspection && link.$$inspection.thumbnailId;
            return id ? ENV.baseUrl + "/v1/words/media/thumbnails/" + id : null;
          };

          var isChoosable = function (type) {
            return helper.CHOOSABLE_SOURCES.indexOf(type) !== -1;
          };

          // Asks the API what the link is, then applies the answer to the row.
          // Platform links lock the source. Otherwise the lexicographer picks one, pre-selected from the link when it is a clear case.
          var inspect = function (item) {
            var link = (item.link || "").trim();
            item.$$seq = (item.$$seq || 0) + 1;
            var seq = item.$$seq;
            if (!link) {
              item.$$inspection = null;
              item.$$pending = false;
              return;
            }
            item.$$pending = true;
            namesService
              .inspectMediaLink(link, isChoosable(item.type) ? item.type : null)
              .then(
                function (response) {
                  if (seq !== item.$$seq) {
                    return;
                  }
                  var result = response.data || response;
                  item.$$pending = false;
                  item.$$inspection = result;
                  if (result.sourceLocked) {
                    unsavedChanges.quietly(function () { item.type = result.detectedSource; });
                  } else if (!isChoosable(item.type)) {
                    unsavedChanges.quietly(function () { item.type = result.suggestedSource || ""; });
                    if (item.type) {
                      // Ask again with the pre-selected source so the preview matches it.
                      inspect(item);
                    }
                  }
                },
                function () {
                  if (seq !== item.$$seq) {
                    return;
                  }
                  item.$$pending = false;
                  item.$$inspection = { error: "Could not check this link right now.", retry: true };
                }
              );
          };

          // Debounced re-inspection while typing.
          var timers = [];
          scope.on_link_change = function (item) {
            // Answers to earlier keystrokes must not land while the new text waits to be checked.
            item.$$seq = (item.$$seq || 0) + 1;
            item.$$pending = !!(item.link || "").trim();
            if (item.$$timer) {
              $timeout.cancel(item.$$timer);
            }
            item.$$timer = $timeout(function () {
              item.$$timer = null;
              inspect(item);
            }, 400);
            timers.push(item.$$timer);
          };

          scope.retry_media = function (item) {
            inspect(item);
          };

          scope.on_source_change = function (item) {
            inspect(item);
          };

          scope.$on("$destroy", function () {
            timers.forEach(function (timer) {
              $timeout.cancel(timer);
            });
          });

          scope.add_media = function () {
            return scope.word.mediaLinks.push({
              link: "",
              caption: "",
              type: ""
            });
          };

          scope.remove_media = function (index) {
            scope.word.mediaLinks.splice(index, 1);
          };

          scope.move_media = function (index, step) {
            helper.move(scope.word.mediaLinks, index, step);
          };

          // Check each saved link again so legacy sources are fixed up.
          var stopLoadWatch = scope.$watch("word.mediaLinks", function (list) {
            if (!Array.isArray(list)) {
              return;
            }
            stopLoadWatch();
            list.forEach(inspect);
          });

          scope.$watch(
            "word.mediaLinks",
            function () {
              scope.form.$dirty = true;
            },
            true
          );

          var linksOk = function (items) {
            return items.every(function (item) {
              if (item.$$pending || item.$$inspection && item.$$inspection.error) {
                return false;
              }
              var locked = item.$$inspection && item.$$inspection.sourceLocked;
              return locked || isChoosable(item.type);
            });
          };

          scope.$watch(
            function () {
              var items = scope.word && scope.word.mediaLinks;
              if (!Array.isArray(items)) {
                return "ok";
              }
              return linksOk(items) ? "ok" : "invalid";
            },
            function (state) {
              if (scope.form) {
                scope.form.$setValidity("mediaLinkValid", state === "ok");
              }
            }
          );
        }
      };
    }
  ])
  .directive("variants", [
    "$stateParams",
    "geolocationService",
    function ($stateParams, geolocationService) {
      return {
        replace: true,
        restrict: "E",
        templateUrl: "tmpls/words/directives/variants.html",
        link: function (scope) {
          geolocationService.load().then(function (geolocation) {
            scope.geolocationList = geolocation;
          });

          if (!$stateParams.entry) {
            scope.word.variants = [];
          }

          scope.updateGeolocation = function (variant) {
            var selectedGeo = scope.geolocationList.find(function (geo) {
              return geo.place === variant.geolocation.place;
            });
            if (selectedGeo) {
              variant.geolocation.region = selectedGeo.region;
            }
          };

          scope.add_variant = function () {
            return scope.word.variants.push({
              word: "",
              geolocation: {
                place: "",
                region: ""
              }
            });
          };

          scope.remove_variant = function (index) {
            scope.word.variants.splice(index, 1);
          };

          scope.$watch(
            "word.variants",
            function () {
              scope.form.$dirty = true;
            },
            true
          );
        }
      };
    }
  ])
  .directive("feedback", [
    "NamesService",
    "$uibModal",
    "$stateParams",
    "$rootScope",
    function (api, $uibModal, $stateParams, $rootScope) {
      return {
        //replace: true,
        restrict: "EA",
        templateUrl: "tmpls/words/feedbacks.html",
        link: function (scope, element, attributes) {
          api.getFeedback($stateParams.entry, function (resp) {
            scope.feedbacks = resp;
          });
          scope.showFeedbacks = function () {
            $uibModal.open({
              templateUrl: "tmpls/words/partials/feedbackModal.html",
              size: "md",
              controller: function ($scope, $uibModalInstance) {
                $scope.modalTitle = "Feedbacks on " + attributes.word;
                $scope.feedbacks = scope.feedbacks;
                $scope.isAdmin = $rootScope.isAdmin;
                // delete all feedbacks and closes modal
                $scope.deleteFeedbacks = function () {
                  api.deleteFeedbacks(attributes.word, function () {
                    $scope.feedbacks.splice(0, $scope.feedbacks.length);
                    $uibModalInstance.close();
                  });
                };
                // delete one feedback by id and remove from list
                $scope.deleteFeedback = function (feedback) {
                  api.deleteFeedback(feedback.id, feedback.word, function () {
                    $scope.feedbacks.splice($scope.feedbacks.indexOf(feedback), 1);
                    if (!$scope.feedbacks.length) {
                      $uibModalInstance.close();
                    }
                  });
                };
                $scope.cancel = function () {
                  $uibModalInstance.dismiss("cancel");
                };
              }
            });
          };
        }
      };
    }
  ])
  .directive("history", [
    "$uibModal",
    function ($uibModal) {
      var MAX_EVENTS = 10;
      var KINDS = [
        { list: "publishers", label: "Published", css: "label-success" },
        { list: "modifiers", label: "Modified", css: "label-info" },
        { list: "unpublishers", label: "Unpublished", css: "label-warning" }
      ];

      // Merge the three audit lists of an entry into one timeline, newest first.
      var buildTimeline = function (entry) {
        var events = [];
        KINDS.forEach(function (kind) {
          (entry && entry[kind.list] || []).forEach(function (stamp) {
            events.push({
              action: kind.label,
              css: kind.css,
              by: stamp.by,
              at: stamp.at,
              fieldsChanged: stamp.fieldsChanged
            });
          });
        });
        return events.sort(function (a, b) {
          return new Date(b.at) - new Date(a.at);
        });
      };

      // The creation event, always shown last (oldest). Words created before the audit trail
      // have no field count, and very old ones may not have a creator recorded.
      var buildCreated = function (entry) {
        if (!entry || !entry.createdAt) return null;
        return {
          action: "Created",
          css: "label-primary",
          by: entry.submittedBy,
          at: entry.createdAt,
          fieldsChanged: entry.createdFieldsCount
        };
      };

      return {
        restrict: "EA",
        templateUrl: "tmpls/words/history.html",
        link: function (scope) {
          scope.historyEvents = [];
          scope.createdEvent = null;
          scope.$watch(function () {
            var w = scope.word || {};
            return [w.publishers, w.modifiers, w.unpublishers, w.createdAt, w.submittedBy, w.createdFieldsCount];
          }, function () {
            scope.historyEvents = buildTimeline(scope.word);
            scope.createdEvent = buildCreated(scope.word);
          }, true);

          scope.showHistory = function () {
            $uibModal.open({
              templateUrl: "tmpls/words/partials/historyModal.html",
              size: "md",
              controller: function ($scope, $uibModalInstance) {
                $scope.modalTitle = "History of " + (scope.word && scope.word.word || "");
                // Latest events first; the creation event is pinned at the bottom even when truncated.
                $scope.events = scope.historyEvents.slice(0, MAX_EVENTS);
                $scope.total = scope.historyEvents.length;
                $scope.created = scope.createdEvent;
                $scope.counts = KINDS.map(function (kind) {
                  return { label: kind.label, css: kind.css, count: (scope.word && scope.word[kind.list] || []).length };
                });
                $scope.cancel = function () {
                  $uibModalInstance.dismiss("cancel");
                };
              }
            });
          };
        }
      };
    }
  ]);
