# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.17"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.17/bun-rad-studio-v1.6.17-macos-arm64.tar.gz"
      sha256 "dd74bd1041060e6327ecbb9b2d45f2ac1d370bbd43867fa83199499d92bbd93f"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.17/bun-rad-studio-v1.6.17-macos-x64.tar.gz"
      sha256 "e9ada94229b3aef88f5dde8394809f4628bfc77f9b64e80c6c8d97198e7cfea9"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.17/bun-rad-studio-v1.6.17-linux-arm64.tar.gz"
      sha256 "434f33afd58cafdc30528970acc3390bb686ea2439bee91cbf7f745a7e9a4acc"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.17/bun-rad-studio-v1.6.17-linux-x64.tar.gz"
      sha256 "72460d312aa2015fd0b4e333719a2cf42bd30a8c59fd0b7ba5d6bbbc8bd4ed91"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
