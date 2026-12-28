# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.19"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.19/bun-rad-studio-v1.6.19-macos-arm64.tar.gz"
      sha256 "b2f5a30703244534f1394cdd75af0c3cef0820f8cede62679f02d282e78e22f2"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.19/bun-rad-studio-v1.6.19-macos-x64.tar.gz"
      sha256 "d4042e16d1955a6f0ff6e3625a2852095f7dec149f027d703d378e713ec706e7"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.19/bun-rad-studio-v1.6.19-linux-arm64.tar.gz"
      sha256 "afc5cdfda4cf48fc2746cc598d900c41deb528a849fd95a41a989966b9e2a5bb"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.19/bun-rad-studio-v1.6.19-linux-x64.tar.gz"
      sha256 "d43fcb461d2529a437fbca0b356e04937988396e837aa98245044f3cf89d58eb"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
