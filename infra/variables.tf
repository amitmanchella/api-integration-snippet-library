variable "region" {
  type    = string
  default = "us-east-1"
}
variable "certificate_arn" {
  type        = string
  description = "Existing ACM certificate for the workspace hostname."
}
variable "image_tag" {
  type        = string
  description = "Release tag present in both ECR repositories."
  default     = "3.8.0"
}
variable "instance_type" {
  type    = string
  default = "t3.small"
}
variable "database_size_gb" {
  type    = number
  default = 40
}
