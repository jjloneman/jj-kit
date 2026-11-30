/*
 * Fabricated files of the kinds `prettier-plugin-sh` claims and the base
 * drops, shared by the base's and the zsh variant's tests.
 */

/**
 * A fabricated file of each kind the base drops, with contents the shell
 * printer would rewrite where it can.
 */
export const DROPPED_FILES: {
  /** What the file is, for the test's name. */
  description: string;

  /** The file's path. */
  filePath: string;

  /** The file's contents. */
  text: string;
}[] = [
  {
    description: "a `.gitignore`",
    filePath: ".gitignore",
    text: "node_modules/\n*.log   \n",
  },
  {
    description: "another ignore file",
    filePath: ".dockerignore",
    text: "node_modules\n",
  },
  {
    description: "a `.env`",
    filePath: ".env",
    text: "URL=http://example.test/?a=1&b=2\n",
  },
  {
    description: "a `.env.*`",
    filePath: ".env.local",
    text: "URL=http://example.test/?a=1&b=2\n",
  },
  {
    description: "a `.properties` file",
    filePath: "app.properties",
    text: "a.b = 1\n",
  },
  {
    description: "a `.vcf` file",
    filePath: "card.vcf",
    text: "BEGIN:VCARD\nEND:VCARD\n",
  },
  {
    description: "a `.ics` file",
    filePath: "events.ics",
    text: "BEGIN:VCALENDAR\nEND:VCALENDAR\n",
  },
  {
    description: "a `CODEOWNERS`",
    filePath: ".github/CODEOWNERS",
    text: "*   @owner\n",
  },
  {
    description: "a `.gitattributes`",
    filePath: ".gitattributes",
    text: "*.sh   text eol=lf\n",
  },
  {
    description: "a `hosts` file",
    filePath: "hosts",
    text: "::1   localhost\n",
  },
  { description: "a `.nvmrc`", filePath: ".nvmrc", text: "26\n" },
  {
    description: "a Dockerfile",
    filePath: "Dockerfile",
    text: "FROM node:26\nRUN   echo hi\n",
  },
  { description: "a Nushell script", filePath: "a.nu", text: "ls\n" },
  {
    description: "a csh startup file",
    filePath: ".cshrc",
    text: "set path = ( ~/bin $path )\n",
  },
  {
    description: "a tmux config",
    filePath: ".tmux.conf",
    text: "set -g mouse on\n",
  },
  {
    description: "a `.flaskenv`, which is dotenv",
    filePath: ".flaskenv",
    text: "URL=http://example.test/?a=1&b=2\n",
  },
  {
    description: "a Plan 9 rc script",
    filePath: "bin/serve",
    text: "#!/bin/rc\necho hi\n",
  },
  {
    description: "a Tcsh script",
    filePath: "a.csh",
    text: "if ($a == 1) then\n  echo hi\nendif\n",
  },
  {
    description: "an ignore file in husky's folder",
    filePath: ".husky/.gitignore",
    text: "_\n",
  },
  {
    description: "a `.env` in husky's folder",
    filePath: ".husky/.env",
    text: "URL=http://example.test/?a=1&b=2\n",
  },
  {
    description: "a Perl `.cgi` script",
    filePath: "cgi-bin/form.cgi",
    text: "my %h = (a => 1);\n",
  },
  {
    description: "a `.tmux` config",
    filePath: "theme.tmux",
    text: "set -g   mouse on\n",
  },
];
