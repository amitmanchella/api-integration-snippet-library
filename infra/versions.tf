terraform {
  required_version = ">= 1.10, < 2.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.90"
    }
  }
}
provider "aws" {
  region = var.region
  default_tags {
    tags = {
      Service     = "snippet-library"
      Team        = "platform-engineering"
      Environment = "production"
      ManagedBy   = "terraform"
    }
  }
}
