# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.11"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.11/bun-rad-studio-v1.6.11-macos-arm64.tar.gz"
      sha256 "3659c6f282e4c9f2583cd7405d0759271eab61844f6ccbf59b2c99dfe8ce8e0f"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.11/bun-rad-studio-v1.6.11-macos-x64.tar.gz"
      sha256 "5927542b1ddf66224e89e839058e78f6d56bd4c12011ddbc863dea274eacd72b"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.11/bun-rad-studio-v1.6.11-linux-arm64.tar.gz"
      sha256 "8c5403d94c21163e742654252e42e34c08e3428c99e9345b20b7740fe02a235d"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.11/bun-rad-studio-v1.6.11-linux-x64.tar.gz"
      sha256 "8676c3c14e850d0655f7a76b58cc1c497fb25dfc0cdaf958f123fd5e34641e96"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
