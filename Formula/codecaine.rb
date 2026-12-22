# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.14"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.14/bun-rad-studio-v1.6.14-macos-arm64.tar.gz"
      sha256 "fe0245f9fc7f92fc9fec2d5fbaa3674b0cd380d6d5e6b46338210d670189c2a6"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.14/bun-rad-studio-v1.6.14-macos-x64.tar.gz"
      sha256 "349edf8a9cae7158fe6bed3639fe2997c9d00d52aa61bc72dc906b552992763d"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.14/bun-rad-studio-v1.6.14-linux-arm64.tar.gz"
      sha256 "31ef57b038e1c0ca5f0980c3f9a0240635fd0fc6d88bc582038cbf168e1d6cb3"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.14/bun-rad-studio-v1.6.14-linux-x64.tar.gz"
      sha256 "1a2c8ffe154cbfe133063e48f4a421f9894ef025c46b4d0be6ce15c0744b5d7a"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
