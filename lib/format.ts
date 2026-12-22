export const formatSom = (n: number) =>
  new Intl.NumberFormat("en-US").format(Math.round(n)).replace(/,/g, " ");
