{
  description = "streamdeck-tools: Deck Tools Stream Deck plugin";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { nixpkgs, flake-utils, ... }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs { inherit system; };
      in
      {
        devShells.default = pkgs.mkShellNoCC {
          # mkShellNoCC: no Nix compiler/SDK env (DEVELOPER_DIR, SDKROOT), so
          # swiftc and sourcekit-lsp resolve to the host's Xcode Command Line
          # Tools, which build the Swift helper.
          packages = with pkgs; [
            # Node toolchain + editor tooling
            nodejs_24
            typescript-language-server
            vscode-langservers-extracted

            # Task runner
            go-task

            # pre-commit and the hooks it runs (talisman is built by pre-commit)
            pre-commit
            yamllint
            markdownlint-cli
            commitizen
          ];
        };
      });
}
