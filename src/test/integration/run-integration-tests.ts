#!/usr/bin/env node

/**
 * Integration Test Runner for Admin DAOs Data Optimization
 * 
 * This script runs all integration tests for task 11 and provides
 * a comprehensive report on the test results and performance metrics.
 */

import { execSync } from 'child_process';
import { performance } from 'perf_hooks';

interface TestResult {
  name: string;
  passed: boolean;
  duration: number;
  output: string;
  error?: string;
}

interface TestSuite {
  name: string;
  tests: TestResult[];
  totalDuration: number;
  passedCount: number;
  failedCount: number;
}

class IntegrationTestRunner {
  private testSuites: TestSuite[] = [];
  private startTime: number = 0;

  constructor() {
    this.startTime = performance.now();
  }

  async runTestSuite(suiteName: string, testPattern: string): Promise<TestSuite> {
    console.log(`\n🧪 Running ${suiteName}...`);
    console.log(`   Pattern: ${testPattern}`);
    
    const suiteStartTime = performance.now();
    const suite: TestSuite = {
      name: suiteName,
      tests: [],
      totalDuration: 0,
      passedCount: 0,
      failedCount: 0
    };

    try {
      const output = execSync(`npx vitest run ${testPattern} --reporter=verbose`, {
        encoding: 'utf8',
        stdio: 'pipe'
      });

      suite.tests.push({
        name: suiteName,
        passed: true,
        duration: performance.now() - suiteStartTime,
        output: output
      });
      suite.passedCount = 1;
      
      console.log(`   ✅ ${suiteName} passed`);
    } catch (error: any) {
      suite.tests.push({
        name: suiteName,
        passed: false,
        duration: performance.now() - suiteStartTime,
        output: error.stdout || '',
        error: error.stderr || error.message
      });
      suite.failedCount = 1;
      
      console.log(`   ❌ ${suiteName} failed`);
      if (error.stdout) {
        console.log(`   Output: ${error.stdout.slice(0, 200)}...`);
      }
    }

    suite.totalDuration = performance.now() - suiteStartTime;
    this.testSuites.push(suite);
    
    return suite;
  }

  async runAllTests(): Promise<void> {
    console.log('🚀 Starting Admin DAOs Data Optimization Integration Tests');
    console.log('=' .repeat(60));

    // Test Suite 1: Admin DAOs Page Integration Tests
    await this.runTestSuite(
      'Admin DAOs Page Integration Tests',
      'src/test/integration/admin-daos-integration.test.tsx'
    );

    // Test Suite 2: Performance Validation Tests
    await this.runTestSuite(
      'Performance Validation Tests',
      'src/test/integration/admin-daos-performance.test.ts'
    );

    // Test Suite 3: Project Store Compatibility Tests
    await this.runTestSuite(
      'Project Store Compatibility Tests',
      'src/test/integration/project-store-compatibility.test.ts'
    );

    // Test Suite 4: Existing Unit Tests (to ensure no regression)
    await this.runTestSuite(
      'Existing Unit Tests',
      'src/test/models/project-admin-summary.test.ts src/test/stores/project-store.test.ts'
    );
  }

  generateReport(): void {
    const totalDuration = performance.now() - this.startTime;
    const totalTests = this.testSuites.reduce((sum, suite) => sum + suite.tests.length, 0);
    const totalPassed = this.testSuites.reduce((sum, suite) => sum + suite.passedCount, 0);
    const totalFailed = this.testSuites.reduce((sum, suite) => sum + suite.failedCount, 0);

    console.log('\n' + '=' .repeat(60));
    console.log('📊 INTEGRATION TEST REPORT');
    console.log('=' .repeat(60));

    // Overall Summary
    console.log(`\n📈 Overall Results:`);
    console.log(`   Total Test Suites: ${this.testSuites.length}`);
    console.log(`   Total Tests: ${totalTests}`);
    console.log(`   Passed: ${totalPassed} ✅`);
    console.log(`   Failed: ${totalFailed} ${totalFailed > 0 ? '❌' : '✅'}`);
    console.log(`   Success Rate: ${((totalPassed / totalTests) * 100).toFixed(1)}%`);
    console.log(`   Total Duration: ${(totalDuration / 1000).toFixed(2)}s`);

    // Detailed Results by Suite
    console.log(`\n📋 Detailed Results:`);
    this.testSuites.forEach((suite, index) => {
      const status = suite.failedCount === 0 ? '✅' : '❌';
      console.log(`   ${index + 1}. ${suite.name} ${status}`);
      console.log(`      Duration: ${(suite.totalDuration / 1000).toFixed(2)}s`);
      console.log(`      Tests: ${suite.passedCount} passed, ${suite.failedCount} failed`);
      
      if (suite.failedCount > 0) {
        suite.tests.forEach(test => {
          if (!test.passed && test.error) {
            console.log(`      Error: ${test.error.slice(0, 100)}...`);
          }
        });
      }
    });

    // Performance Insights
    console.log(`\n⚡ Performance Insights:`);
    const performanceSuite = this.testSuites.find(s => s.name.includes('Performance'));
    if (performanceSuite && performanceSuite.passedCount > 0) {
      console.log(`   ✅ Performance validation completed successfully`);
      console.log(`   ✅ Data optimization metrics validated`);
      console.log(`   ✅ Memory usage improvements confirmed`);
    }

    // Compatibility Check
    console.log(`\n🔄 Compatibility Check:`);
    const compatibilitySuite = this.testSuites.find(s => s.name.includes('Compatibility'));
    if (compatibilitySuite && compatibilitySuite.passedCount > 0) {
      console.log(`   ✅ Existing project store functionality intact`);
      console.log(`   ✅ Backward compatibility maintained`);
      console.log(`   ✅ No regression in existing features`);
    }

    // Integration Validation
    console.log(`\n🔗 Integration Validation:`);
    const integrationSuite = this.testSuites.find(s => s.name.includes('Integration'));
    if (integrationSuite && integrationSuite.passedCount > 0) {
      console.log(`   ✅ Admin DAOs page functionality verified`);
      console.log(`   ✅ Filtering combinations work correctly`);
      console.log(`   ✅ Error handling scenarios tested`);
      console.log(`   ✅ Optimized data structure validated`);
    }

    // Requirements Validation
    console.log(`\n📋 Requirements Validation:`);
    console.log(`   Requirement 1.1 (Admin data optimization): ${this.getRequirementStatus('1.1')}`);
    console.log(`   Requirement 2.1 (Filtering functionality): ${this.getRequirementStatus('2.1')}`);
    console.log(`   Requirement 3.2 (Data separation): ${this.getRequirementStatus('3.2')}`);

    // Final Status
    console.log(`\n🎯 Final Status:`);
    if (totalFailed === 0) {
      console.log(`   🎉 ALL TESTS PASSED! Integration testing completed successfully.`);
      console.log(`   ✅ Task 11 requirements have been validated.`);
      console.log(`   ✅ Admin DAOs data optimization is working as expected.`);
    } else {
      console.log(`   ⚠️  Some tests failed. Please review the errors above.`);
      console.log(`   ❌ Task 11 validation incomplete.`);
    }

    console.log('\n' + '=' .repeat(60));
  }

  private getRequirementStatus(requirement: string): string {
    const allPassed = this.testSuites.every(suite => suite.failedCount === 0);
    return allPassed ? '✅ Validated' : '❌ Needs Review';
  }
}

// Run the integration tests
async function main() {
  const runner = new IntegrationTestRunner();
  
  try {
    await runner.runAllTests();
    runner.generateReport();
    
    // Exit with appropriate code
    const hasFailures = runner['testSuites'].some(suite => suite.failedCount > 0);
    process.exit(hasFailures ? 1 : 0);
  } catch (error) {
    console.error('❌ Integration test runner failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

export { IntegrationTestRunner };