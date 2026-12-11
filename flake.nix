{
  description = "JSON-on-stdin commands for Grist records";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      each =
        f:
        nixpkgs.lib.genAttrs systems (
          system: f nixpkgs.legacyPackages.${system}
        );
    in
    {
      packages = each (pkgs: {
        default = pkgs.buildNpmPackage {
          pname = "grist-cli";
          version = "0.1.0";
          src = ./.;
          npmDepsHash = "sha256-waoC5sl217gjSFrmwSJBzheX9ZYGx9R4cLMvOZx0EsA=";
          dontNpmBuild = true;
          meta = {
            mainProgram = "grist-cli";
            description = "JSON-on-stdin commands for Grist records";
            license = pkgs.lib.licenses.asl20;
          };
        };
      });
      devShells = each (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.nodejs ];
        };
      });
    };
}
