# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.18"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.18/bun-rad-studio-v1.6.18-macos-arm64.tar.gz"
      sha256 "4b544948057abef190f6ca882f458e26a50c08db5e4322fdfd6f0f2237ffa835"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.18/bun-rad-studio-v1.6.18-macos-x64.tar.gz"
      sha256 "8d907a0bc80aa2a2e05e7824aca69df4a3b4b6447b7e051738e61a42ab7585b7"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.18/bun-rad-studio-v1.6.18-linux-arm64.tar.gz"
      sha256 "f368b2190e1117b4d4f7bdd6adff0da9b70cd14f7cebd0f1401bccaf2b63e391"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.18/bun-rad-studio-v1.6.18-linux-x64.tar.gz"
      sha256 "2f1e85ef7146b6272acc6c3b4376f958de6db92128982c2a75341d7d7eb7045a"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
