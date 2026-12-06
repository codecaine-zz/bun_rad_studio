# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.8"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.8/bun-rad-studio-v1.6.8-macos-arm64.tar.gz"
      sha256 "4db0b4aed5717e05efafb523032f71db419744a9d4ee2ccd68b38510176323ee"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.8/bun-rad-studio-v1.6.8-macos-x64.tar.gz"
      sha256 "177f5663f38ee5360b5b337dde5aad92f846ab81f7f37272ee0e11b579337de1"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.8/bun-rad-studio-v1.6.8-linux-arm64.tar.gz"
      sha256 "5813422703018a3a6cba705f79b8156953fafd77c7f46bc7f6abe4b6efc2f036"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.8/bun-rad-studio-v1.6.8-linux-x64.tar.gz"
      sha256 "386c99aedfa16f1ef5905d9fbbad89d692c36dd0936b51161ca09dc8feb43911"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
