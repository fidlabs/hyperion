// eslint-disable-next-line @typescript-eslint/no-require-imports
const { stripVTControlCharacters } = require('node:util');

// noinspection JSUnusedGlobalSymbols
module.exports = {
  ignore: 'hostname,context,pid',
  messageFormat(log, messageKey, _levelLabel, { colors }) {
    const message = colors.green(
      stripVTControlCharacters(String(log[messageKey] ?? '')),
    );

    if (!log.context) return message;

    const context = stripVTControlCharacters(`[${log.context}]`);
    const orange =
      colors.green('x') === 'x' ? context : `\x1b[38;5;208m${context}\x1b[39m`;

    return `${orange} ${message}`;
  },
};
