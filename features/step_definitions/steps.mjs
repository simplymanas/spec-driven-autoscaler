// Glue between the Gherkin steps and the code. Every Then step asserts.
import { Given, When, Then, Before } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { decide } from '../../src/decide.mjs';
import { plan } from '../../src/plan.mjs';

// A valid reading with nothing to add, so each scenario states only what it's about.
Before(function () {
  this.input = {
    demand: 0, headroom: 0, running: 0, pending: 0,
    step: 1, quota: 1_000_000, metricsAgeMinutes: 1,
  };
});

// One service
Given('instances launch in groups of {int}', function (n) { this.input.step = n; });
Given('the service quota is {int}', function (n) { this.input.quota = n; });
Given('the forecast needs {int} instances', function (n) { this.input.demand = n; });
Given('the forecast is missing', function () { delete this.input.demand; });
Given('the headroom is {int} instance(s)', function (n) { this.input.headroom = n; });
Given('{int} instance(s) are running and {int} are pending', function (running, pending) {
  Object.assign(this.input, { running, pending });
});
Given('the metrics were read {int} minute(s) ago', function (m) { this.input.metricsAgeMinutes = m; });

When('the scaler runs', function () { this.result = decide(this.input); });

Then('{int} instances are added', function (n) { assert.equal(this.result.add, n); });
Then('no instances are added', function () { assert.equal(this.result.add, 0); });
Then('a {string} alert is raised', function (code) { assert.equal(this.result.alert, code); });
Then('no alert is raised', function () { assert.equal(this.result.alert, null); });

// A batch of services
const COLUMNS = {
  service: 'service', demand: 'demand', headroom: 'headroom', running: 'running', pending: 'pending',
  step: 'step', quota: 'quota', 'metrics age': 'metricsAgeMinutes',
};

Given('the readings are:', function (table) {
  this.readings = table.hashes().map((row) => {
    const reading = {};
    for (const [column, value] of Object.entries(row)) {
      const field = COLUMNS[column];
      assert.ok(field, `Unknown column "${column}" in the feature file`);
      reading[field] = field === 'service' ? value : Number(value);
    }
    return reading;
  });
});

When('the batch runs', function () { this.batch = plan(this.readings); });

Then('the plan is:', function (table) {
  const expected = table.hashes().map((r) => ({ service: r.service, add: Number(r.add), alert: r.alert || null }));
  assert.deepEqual(this.batch.services, expected);
});

Then('the summary shows {int} services, {int} scaled, {int} instances added', function (services, scaled, instances) {
  const { summary } = this.batch;
  assert.deepEqual({ services: summary.services, scaled: summary.scaled, instances: summary.instances }, { services, scaled, instances });
});

Then('the summary counts {int} {string} alert(s)', function (n, code) {
  assert.equal(this.batch.summary.alerts[code] ?? 0, n);
});
