import waitOn from "wait-on";

const endpoint = `127.0.0.1:${process.env.PORT || 8000}/api/health`;
try {
  await waitOn({ resources: [`http-get://${endpoint}`], timeout: 120000 });
} catch {
  console.error(`The backend did not start at http://${endpoint}. Check the backend output above.`);
  process.exitCode = 1;
}
