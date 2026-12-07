# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.9"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.9/bun-rad-studio-v1.6.9-macos-arm64.tar.gz"
      sha256 "20cee774b86fc71320ab5f8f221d9a0f3c0eba5ccc095a6677e208f409d30869"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.9/bun-rad-studio-v1.6.9-macos-x64.tar.gz"
      sha256 "f955ecc8fab00a5eec2634386548f4ba53e658bcc0d8e915ffc81ea2d52db395"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.9/bun-rad-studio-v1.6.9-linux-arm64.tar.gz"
      sha256 "09fc30b68e07e0d505ea19d8f7bbc7f5ea00c5c7efc71d68d369f1a16d70e207"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.9/bun-rad-studio-v1.6.9-linux-x64.tar.gz"
      sha256 "705478a8008f0decaca00008ddbd4dcc572a4f3abc4b752c8531e2fd6dddf73f"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
