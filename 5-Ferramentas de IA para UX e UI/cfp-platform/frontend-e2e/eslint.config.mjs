import playwright from "eslint-plugin-playwright";
import baseConfig from "../eslint.config.mjs";

const eslintConfig = [
    ...baseConfig,
    {
        ...playwright.configs["flat/recommended"],
        files: ["src/**/*.{spec,test}.{ts,js}", "playwright.config.mts"]
    }
];

export default eslintConfig;
