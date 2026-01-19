const axios = require('axios');

async function runLoadTest(durationSeconds = 10, targetRPS = 100) {
    const url = 'http://localhost:3000/events';
    const totalRequests = durationSeconds * targetRPS;
    const intervalMs = 1000 / targetRPS;

    console.log(`Starting load test: ${targetRPS} RPS for ${durationSeconds} seconds...`);

    let successCount = 0;
    let errorCount = 0;
    let startTime = Date.now();

    for (let i = 0; i < totalRequests; i++) {
        axios.post(url, {
            eventType: 'user.registered',
            payload: {
                userId: `user-${i}-${Date.now()}`,
                email: `user${i}@example.com`,
                username: `user${i}`
            }
        })
            .then(() => { successCount++; })
            .catch((err) => {
                if (err.response && err.response.status === 429) {
                    // Rate limited - this is expected if we exceed the limit
                }
                errorCount++;
            });

        // Simple delay to control RPS
        await new Promise(resolve => setTimeout(resolve, intervalMs));
    }

    // Wait a bit for pending requests
    await new Promise(resolve => setTimeout(resolve, 2000));

    let endTime = Date.now();
    console.log('--- Load Test Results ---');
    console.log(`Total duration: ${(endTime - startTime) / 1000}s`);
    console.log(`Successful requests: ${successCount}`);
    console.log(`Failed/Rate-limited requests: ${errorCount}`);
    console.log(`Actual RPS: ${(successCount + errorCount) / ((endTime - startTime) / 1000)}`);
}

runLoadTest().catch(console.error);
