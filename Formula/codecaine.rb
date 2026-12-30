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
      sha256 "55d5c7ef4a359d87032d0452561ef54417b4c3697c4f82dfca2f937f55386f0b"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.20/bun-rad-studio-v1.6.20-macos-x64.tar.gz"
      sha256 "68183a8283787afe216b0ad95831ffccbb98df26675e01f23df960c59f081c7d"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.20/bun-rad-studio-v1.6.20-linux-arm64.tar.gz"
      sha256 "37146e9dddfbb86c77e196c7468a7ea1f5f74173dbd93a3f26aaf9c75b202818"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.20/bun-rad-studio-v1.6.20-linux-x64.tar.gz"
      sha256 "21cd243baf9ff0e1f2ede7f6de68ce95b5181e6cf66f54670cca05c14e2a8d62"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
