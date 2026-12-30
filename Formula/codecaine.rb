# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.20"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.20/bun-rad-studio-v1.6.20-macos-arm64.tar.gz"
      sha256 "8ea0e7a7257373b1e6c4c03ad787960f8bfea9894c1d613903c84afa8eab694c"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.20/bun-rad-studio-v1.6.20-macos-x64.tar.gz"
      sha256 "650b77c1e03ba7d790a501537d78a3c8f2ef168be0216b74e5e33a2d9618ce62"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.20/bun-rad-studio-v1.6.20-linux-arm64.tar.gz"
      sha256 "c41902628eff00dcdf3b02f931bac9eff5f88ace118224237c2da781e84d7930"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.20/bun-rad-studio-v1.6.20-linux-x64.tar.gz"
      sha256 "9d8ad561d20047b522b314cc55d520139a664c9d1199d411895a5483b8d07308"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
