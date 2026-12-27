/** The notices of the bundled libraries, written by `licences.ts` when the app is built. */
declare module 'virtual:licences' {
  const notices: readonly { readonly libraries: readonly string[]; readonly paragraphs: readonly string[] }[];
  export default notices;
}
