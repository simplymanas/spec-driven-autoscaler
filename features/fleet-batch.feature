Feature: Scale-up decisions, a batch of services
  The scaler receives one reading per service. Each service is decided on its own.
  Source of truth: specs/autoscaler/spec.md.

  @R6
  Rule: One bad service never blocks the others

    Scenario: A stale reading adds nothing, the rest are still decided
      Given the readings are:
        | service  | demand | headroom | running | pending | step | quota | metrics age |
        | search   | 10     | 2        | 6       | 0       | 2    | 30    | 1           |
        | checkout | 12     | 2        | 8       | 0       | 4    | 40    | 9           |
        | payments | 5      | 1        | 2       | 0       | 2    | 20    | 1           |
      When the batch runs
      Then the plan is:
        | service  | add | alert         |
        | checkout | 0   | STALE_METRICS |
        | payments | 4   |               |
        | search   | 6   |               |
      And the summary shows 3 services, 2 scaled, 10 instances added
      And the summary counts 1 "STALE_METRICS" alert

  @R7
  Rule: A service listed twice is ambiguous

    Scenario: Both readings for a duplicate service add nothing
      Given the readings are:
        | service  | demand | headroom | running | pending | step | quota | metrics age |
        | search   | 10     | 2        | 6       | 0       | 2    | 30    | 1           |
        | search   | 4      | 2        | 6       | 0       | 2    | 30    | 1           |
        | payments | 5      | 1        | 2       | 0       | 2    | 20    | 1           |
      When the batch runs
      Then the plan is:
        | service  | add | alert             |
        | payments | 4   |                   |
        | search   | 0   | DUPLICATE_SERVICE |
        | search   | 0   | DUPLICATE_SERVICE |
      And the summary counts 2 "DUPLICATE_SERVICE" alerts
