export class App {
  constructor(_opts?: any) {}
  getInstallationOctokit(_installationId: number) {
    return Promise.resolve({
      request: Object.assign(
        jest.fn().mockResolvedValue({
          data: {
            stats: { additions: 10, deletions: 2 },
            files: [{ filename: "src/index.ts" }],
          },
        }),
        { endpoint: { DEFAULTS: {} } },
      ),
    });
  }
}