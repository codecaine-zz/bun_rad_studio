# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.13"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.13/bun-rad-studio-v1.6.13-macos-arm64.tar.gz"
      sha256 "eb55636ec22f82c62ce2c4400bbf8bffd3444daf327522684825d4eee976888a"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.13/bun-rad-studio-v1.6.13-macos-x64.tar.gz"
      sha256 "3db09c05212c3504bd5cf048f19a5cef6b6602ddda77b17fb2f9b4b4c5d44626"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.13/bun-rad-studio-v1.6.13-linux-arm64.tar.gz"
      sha256 "92ec444f2b486a5f24c7b9b0146607adfa3ab56ad493273926c1b1072bb18a67"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.13/bun-rad-studio-v1.6.13-linux-x64.tar.gz"
      sha256 "432b74013ab384f5289fe5fae44cf66ec7864494a500c126fc0319eddffbe273"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
