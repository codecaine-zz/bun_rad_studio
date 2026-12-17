# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.12"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.12/bun-rad-studio-v1.6.12-macos-arm64.tar.gz"
      sha256 "8e08b903dff576cf0cdc6d0acb63dbeaa11eae276614f8aae8cf7ac737aa5bb1"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.12/bun-rad-studio-v1.6.12-macos-x64.tar.gz"
      sha256 "657d9657b8e1451d09c9179da69f5bd270de7de898b4654e841e5bb01975b870"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.12/bun-rad-studio-v1.6.12-linux-arm64.tar.gz"
      sha256 "de83d066143259cfa224afa2ec15eb887c422fd455f6b952a61532a75c98f4e0"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.12/bun-rad-studio-v1.6.12-linux-x64.tar.gz"
      sha256 "9a7f85946c670c91df883efa036db65b78a9bd31b08ec70e0d834dac8dd2c6dc"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
