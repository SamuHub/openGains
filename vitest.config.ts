import { defineConfig } from "vitest/config";

// Solo nuestro código: data-sources/ contiene repos de terceros que nunca deben ejecutarse.
export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts"],
    exclude: ["**/node_modules/**", "data-sources/**"],
  },
});
