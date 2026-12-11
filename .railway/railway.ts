import { defineRailway, github, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "feedbackschool";
export default defineRailway(() => {
  const feedbackschool = service("feedbackschool", {
    source: github("sanjarbekweb/feedbackschool", { branch: "main", checkSuites: false }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    healthcheck: "/api/health",
    healthcheckTimeout: 120,
    // `railway config migrate` (CLI 5.71.0) drops these; carried over by hand from railway.json.
    deploy: { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 5 },
    // No start command here on purpose: the Dockerfile CMD runs migrations, admin provisioning, then the API.
    replicas: { "sfo": 1 },
  });

  return project("exquisite-magic", {
    variables: { managed: false },
    resources: [feedbackschool],
  });
});
