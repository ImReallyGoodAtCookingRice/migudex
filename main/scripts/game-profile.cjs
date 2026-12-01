/* Prasant Baral | Version-specific move evidence for game builds */
const hub = require("./competitive.cjs");
const { toID } = require("./runtime.cjs");
function gameContext(species, format, version) {
  const ctx = hub.context(format);
  if (!hub.meta().games.some((g) => g.gen === ctx.gen && g.version === version))
    throw Error("Select a game in this generation.");
  const pokemon = ctx.dex.species.get(species);
  if (!pokemon.exists || pokemon.gen > ctx.gen)
    throw Error("Choose a species from this generation.");
  return { ctx, pokemon };
}
function gameProfile(species, format, version) {
  const profile = hub.profile(species, format);
  const { ctx, pokemon } = gameContext(species, format, version);
  const { lookup, availableMoves } = require("./game-moves.cjs");
  if (pokemon.forme) {
    profile.versionNote =
      "Move acquisition is indexed for default forms. This form has generation and format checks only.";
    return profile;
  }
  const pool = new Set(availableMoves(pokemon.num, version).map(toID));
  profile.builds = profile.builds
    .map((build) => {
      const set = structuredClone(build.set);
      set.moves = build.options.moves.map((slot) => {
        const options = Array.isArray(slot) ? slot : [slot];
        return options.find((m) => pool.has(toID(m))) || options[0];
      });
      const result = hub.checkSet(set, ctx.id);
      const evidence = lookup(pokemon.num, version, result.set.moves);
      return {
        ...build,
        ...result,
        recorded: evidence.results.filter((r) => r.status === "recorded")
          .length,
      };
    })
    .sort(
      (a, b) => Number(b.valid) - Number(a.valid) || b.recorded - a.recorded,
    );
  profile.versionNote = `${pool.size} moves recorded for ${pokemon.name} in ${version}. Legal source builds appear first, then builds with the most recorded moves. Missing entries can require further research.`;
  return profile;
}
function acquisition(species, format, version, moves) {
  const { pokemon } = gameContext(species, format, version);
  if (pokemon.forme)
    throw Error("This lookup covers default-form move records only.");
  return require("./game-moves.cjs").lookup(pokemon.num, version, moves);
}
function starter(species, format, version) {
  let allowedMoves;
  if (version) {
    const { pokemon } = gameContext(species, format, version);
    if (pokemon.forme)
      throw Error(
        "Version-specific starter suggestions cover default forms only. Use Showdown mode for this form.",
      );
    allowedMoves = require("./game-moves.cjs").availableMoves(
      pokemon.num,
      version,
    );
    if (!allowedMoves.length)
      throw Error(
        "No direct move records for this game and Pokémon. Try a different game or Showdown mode.",
      );
  }
  return require("./starter.cjs").proposeStarter({
    species,
    format,
    allowedMoves,
  });
}
module.exports = { gameProfile, acquisition, starter };
