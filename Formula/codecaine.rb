# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.15"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.15/bun-rad-studio-v1.6.15-macos-arm64.tar.gz"
      sha256 "5723e388cec14ef91ca2f9c72146c36d00cd7e68931b9784662dd247d1279290"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.15/bun-rad-studio-v1.6.15-macos-x64.tar.gz"
      sha256 "b38394329b9175f689bad82f52bb648e4326e0c524d5a90a09329552f92c3bff"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.15/bun-rad-studio-v1.6.15-linux-arm64.tar.gz"
      sha256 "91f5119f3efdb3e17127eaf4170ab44633d8923402df834b80da0e7091846f2a"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.15/bun-rad-studio-v1.6.15-linux-x64.tar.gz"
      sha256 "dc5e2260c0a66a7b0b026fd76c37005d234084f952d388e39e5ea5537c6296e3"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
