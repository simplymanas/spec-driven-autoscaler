Feature: Scale-up decisions, one service
  Every minute, decide how many instances to add to one service.
  Goal: enough capacity for the forecast at the lowest cost, never on metrics we can't trust.
  Non-goals: scaling down, the forecast, launching instances, instance types.
  Source of truth: specs/autoscaler/spec.md. Tags name the rule each scenario checks.

  Background:
    Given instances launch in groups of 4
    And the service quota is 40

  @R1
  Rule: Cover the forecast, in whole launch steps

    Scenario Outline: The addition covers the need, rounded up to a step
      Given the forecast needs <demand> instances
      And the headroom is <headroom> instances
      And <running> instances are running and <pending> are pending
      When the scaler runs
      Then <add> instances are added
      And no alert is raised

      Examples:
        | demand | headroom | running | pending | add |
        | 12     | 2        | 8       | 0       | 8   |
        | 10     | 2        | 8       | 0       | 4   |
        | 16     | 4        | 0       | 8       | 12  |
        | 6      | 2        | 10      | 0       | 0   |

  @R2
  Rule: Never go over quota

    Scenario: The quota caps the addition, rounded down to a step
      Given the forecast needs 40 instances
      And the headroom is 6 instances
      And 10 instances are running and 0 are pending
      When the scaler runs
      Then 28 instances are added
      And no alert is raised

    Scenario: No room for even one launch group
      Given the forecast needs 40 instances
      And the headroom is 6 instances
      And 35 instances are running and 3 are pending
      When the scaler runs
      Then no instances are added
      And no alert is raised

  @R3
  Rule: Never scale on stale metrics

    Scenario: Metrics older than 5 minutes block scaling
      Given the forecast needs 12 instances
      And the metrics were read 9 minutes ago
      When the scaler runs
      Then no instances are added
      And a "STALE_METRICS" alert is raised

    Scenario: Metrics exactly 5 minutes old are still trusted
      Given the forecast needs 12 instances
      And the metrics were read 5 minutes ago
      When the scaler runs
      Then 12 instances are added
      And no alert is raised

  @R4
  Rule: Treat a negative instance count as bad metrics

    Scenario: A negative running count blocks scaling
      Given the forecast needs 12 instances
      And -1 instances are running and 0 are pending
      When the scaler runs
      Then no instances are added
      And a "BAD_METRICS" alert is raised

  @R5
  Rule: Never scale on invalid input, and check in a fixed order

    Scenario: A missing forecast is invalid
      Given the forecast is missing
      When the scaler runs
      Then no instances are added
      And a "INVALID_INPUT" alert is raised

    Scenario: A launch group of zero is invalid
      Given instances launch in groups of 0
      And the forecast needs 12 instances
      When the scaler runs
      Then no instances are added
      And a "INVALID_INPUT" alert is raised

    Scenario: Stale metrics win over a negative count
      Given the forecast needs 12 instances
      And the metrics were read 9 minutes ago
      And -1 instances are running and 0 are pending
      When the scaler runs
      Then a "STALE_METRICS" alert is raised

    Scenario: Invalid input wins over everything
      Given instances launch in groups of 0
      And the metrics were read 9 minutes ago
      And -1 instances are running and 0 are pending
      When the scaler runs
      Then a "INVALID_INPUT" alert is raised
