import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, ".claude/**"],
    passWithNoTests: true,
    // Vitest blanks CSS imports by default, `?raw` included; the config sync
    // test reads styles.css as text.
    css: { include: [/src\/styles\.css/] },
  },
});
