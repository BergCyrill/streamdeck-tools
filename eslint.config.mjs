import tseslint from "typescript-eslint";

export default tseslint.config(
	{ ignores: ["**/bin/**", "**/ui/vendor/**", "node_modules/**", "dist/**", ".superpowers/**"] },
	...tseslint.configs.recommended,
);
