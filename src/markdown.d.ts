/** Lets TypeScript import .md files; esbuild's text loader bundles them as strings. */
declare module '*.md' {
	const content: string;
	export default content;
}
